"""Detection of recurring costs (subscriptions, fixed charges, salary).

A series is a group of transactions with the same counterparty, comparable amounts
and a regular interval. Detection is a pure read over the transaction history; the
result is cached in ``recurring_series`` so the user can confirm or dismiss each one
without re-running the analysis.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import statistics
from collections import Counter, defaultdict
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import RecurringSeries, Transaction
from app.parsers.normalize import merchant_key

# (label, low, high) in days; anything outside these windows stays "onregelmatig".
# The 26-35 day band is shared by monthly and 4-weekly schedules and is resolved
# separately, see _cadence_for.
_CADENCES = [
    ("wekelijks", 6, 8),
    ("tweewekelijks", 12, 17),
    ("tweemaandelijks", 55, 70),
    ("per kwartaal", 84, 100),
    ("halfjaarlijks", 172, 195),
    ("jaarlijks", 350, 380),
]
_MONTHLY_BAND = (26, 35)

# How many expected turns a series may miss before it counts as stopped rather than
# late. Three is forgiving enough for a quarterly bill that slips a month and strict
# enough that a cancelled subscription drops out within a season.
MISSED_BEFORE_STOPPED = 3


@dataclass(slots=True)
class DetectedSeries:
    series_key: str
    match_key: str
    label: str
    account_id: int
    category_id: int | None
    counterparty_name: str | None
    counterparty_iban: str | None
    occurrences: int
    average_amount: Decimal
    min_amount: Decimal
    max_amount: Decimal
    median_interval_days: int
    cadence: str
    direction: str
    confidence: float
    first_seen: dt.date
    last_seen: dt.date
    next_expected: dt.date | None
    transaction_ids: list[int]


def _cadence_for(days: int, dates: list[dt.date]) -> str:
    """Name the rhythm. Monthly and four-weekly need care: month lengths vary between
    28 and 31 days, so both land on a similar median interval. Averaging over the whole
    span separates them cleanly - four-weekly is exactly 28.0 days, monthly averages
    30.4 - where a single median cannot."""
    if _MONTHLY_BAND[0] <= days <= _MONTHLY_BAND[1]:
        average = (dates[-1] - dates[0]).days / (len(dates) - 1)
        return "vierwekelijks" if average <= 29 else "maandelijks"
    for label, low, high in _CADENCES:
        if low <= days <= high:
            return label
    return "onregelmatig"


def expected_on_or_after(
    next_expected: dt.date | None,
    interval_days: int,
    *,
    on: dt.date | None = None,
) -> dt.date | None:
    """The first expected occurrence on or after ``on`` (default: today).

    ``RecurringSeries.next_expected`` is a snapshot taken during detection
    (``last_seen + median_interval``). It does not move on its own, so once that date
    passes the series looks overdue forever - and anything filtering on "still to come"
    drops it, however reliably it actually recurs. Stepping the stored date forward by
    the series' own interval restores the expectation without needing a re-run, and
    without writing anything: a detection run remains the only thing that changes the
    stored value.

    Stepping forward stops after :data:`MISSED_BEFORE_STOPPED` intervals. Without a
    limit the rolling never ends, and a subscription cancelled a year and a half ago
    still gets a date next week - which is how a dashboard ends up predicting five
    charges of which four are from series that have not happened since 2025. A series
    that has missed several turns in a row has almost certainly stopped, and then the
    honest answer is "nothing expected" rather than a confident date.

    Returns ``None`` for such a series, and the input unchanged when there is nothing
    to step with.
    """
    if next_expected is None or interval_days <= 0:
        return next_expected
    today = on or dt.date.today()
    if next_expected >= today:
        return next_expected
    missed = (today - next_expected).days
    steps = -(-missed // interval_days)  # ceiling division, so the result is >= today
    if steps > MISSED_BEFORE_STOPPED:
        return None
    return next_expected + dt.timedelta(days=steps * interval_days)


def group_key(transaction: Transaction) -> str | None:
    """Identify the other party in a series.

    The counterparty IBAN wins when there is one: it survives the bank writing the
    same company's name two different ways ("Voorbeeld Direct Vers." next to "Voorbeeld
    Direct Vers. Voorbeeld Direc"). Card payments have no IBAN, so those fall back to
    the merchant taken from the description.

    Deliberately *not* keyed on your own account: a subscription that moved along with
    you from KNAB to ASN is one series, not two.
    """
    iban = (transaction.counterparty_iban or "").strip().upper()
    if iban:
        return f"iban:{iban}"
    key = merchant_key(transaction.counterparty_name, transaction.description)
    return f"naam:{key}" if key else None


def _series_key(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()[:32]


def amount_clusters(rows: list[Transaction], tolerance: float) -> list[list[Transaction]]:
    """Split one counterparty's transactions into groups of comparable amounts.

    A single counterparty often carries more than one rhythm: a health insurer takes a
    monthly premium *and* an occasional yearly settlement many times its size. Left in
    one group the amounts look wildly unstable and the whole counterparty is dismissed,
    losing the premium that is plainly recurring. Splitting first keeps each stream on
    its own merits.
    """
    ordered = sorted(rows, key=lambda row: abs(Decimal(row.amount)))
    clusters: list[list[Transaction]] = []
    current: list[Transaction] = []

    for row in ordered:
        if not current:
            current = [row]
            continue
        amounts = [abs(Decimal(item.amount)) for item in (*current, row)]
        average = sum(amounts) / len(amounts)
        spread = (max(amounts) - min(amounts)) / average if average else Decimal(0)
        if float(spread) <= tolerance:
            current.append(row)
        else:
            clusters.append(current)
            current = [row]
    if current:
        clusters.append(current)
    return clusters


def analyse(
    transactions: list[Transaction],
    *,
    min_occurrences: int,
    amount_tolerance: float,
) -> DetectedSeries | None:
    rows = sorted(transactions, key=lambda row: row.booking_date)
    if len(rows) < min_occurrences:
        return None

    dates = [row.booking_date for row in rows]
    intervals = [(later - earlier).days for earlier, later in zip(dates, dates[1:], strict=False)]
    intervals = [days for days in intervals if days > 0]
    if len(intervals) < min_occurrences - 1:
        return None

    median_interval = int(statistics.median(intervals))
    if median_interval < 5:
        return None  # daily-ish spending is not a subscription

    tolerance_days = max(4, median_interval * 0.3)
    on_schedule = sum(1 for days in intervals if abs(days - median_interval) <= tolerance_days)
    regularity = on_schedule / len(intervals)
    if regularity < 0.6:
        return None

    amounts = [abs(Decimal(row.amount)) for row in rows]
    direction = (
        "credit" if sum(1 for row in rows if Decimal(row.amount) > 0) * 2 > len(rows) else "debit"
    )
    average = sum(amounts) / len(amounts)
    spread = (max(amounts) - min(amounts)) / average if average else Decimal(1)
    if float(spread) > amount_tolerance * 2:
        return None
    amount_stability = max(0.0, 1.0 - float(spread))

    confidence = round(0.5 * regularity + 0.3 * amount_stability + 0.2 * min(len(rows) / 6, 1.0), 4)
    cadence = _cadence_for(median_interval, dates)
    if cadence == "onregelmatig":
        # Repeated spending without a rhythm is not a subscription or a fixed charge.
        return None

    names = [row.counterparty_name for row in rows if row.counterparty_name]
    if names:
        label = Counter(names).most_common(1)[0][0]
    else:
        # Card payments have no counterparty name, and their raw description carries
        # the branch, date and terminal. Use the merchant that was extracted from it.
        label = (merchant_key(None, rows[-1].description) or "Onbekend").title()
    categories = Counter(row.category_id for row in rows if row.category_id)

    return DetectedSeries(
        # The amount belongs in the key: one counterparty can run several streams.
        # The amount belongs in the key: one counterparty can run several streams. The
        # direction is only added for credit series, so every existing debit key - which
        # is nearly all of them - keeps working and keeps its confirm/dismiss flag.
        series_key=_series_key(
            f"{group_key(rows[-1]) or label.lower()}"
            f"{'#credit' if direction == 'credit' else ''}"
            f"#{int(statistics.median(amounts))}"
        ),
        match_key=group_key(rows[-1]) or "",
        label=label or "Onbekend",
        # The account the series is running on now, which is the newest one after a
        # bank switch.
        account_id=rows[-1].account_id,
        category_id=categories.most_common(1)[0][0] if categories else None,
        counterparty_name=names[0] if names else None,
        counterparty_iban=rows[0].counterparty_iban,
        occurrences=len(rows),
        average_amount=Decimal(average).quantize(Decimal("0.01")),
        min_amount=min(amounts),
        max_amount=max(amounts),
        median_interval_days=median_interval,
        cadence=cadence,
        direction=direction,
        confidence=confidence,
        first_seen=dates[0],
        last_seen=dates[-1],
        next_expected=dates[-1] + dt.timedelta(days=median_interval),
        transaction_ids=[row.id for row in rows],
    )


def detect(
    db: Session,
    *,
    min_occurrences: int | None = None,
    amount_tolerance: float | None = None,
    lookback_days: int = 730,
) -> list[DetectedSeries]:
    min_occurrences = min_occurrences or settings.recurring_min_occurrences
    amount_tolerance = (
        amount_tolerance if amount_tolerance is not None else settings.recurring_amount_tolerance
    )
    cutoff = dt.date.today() - dt.timedelta(days=lookback_days)

    rows = list(
        db.scalars(
            select(Transaction).where(
                Transaction.booking_date >= cutoff,
                # Uncategorised shuffling between your own accounts is plumbing; a
                # categorised transfer is a deliberate monthly move worth surfacing.
                or_(
                    Transaction.is_internal_transfer.is_(False),
                    Transaction.category_id.is_not(None),
                ),
            )
        )
    )
    # Keyed on direction as well as counterparty. Money coming *back* from a supplier -
    # a welcome bonus, a yearly settlement, a refund - is not an occurrence of the charge
    # you pay them. Without this split the clustering below, which sorts on the absolute
    # amount, happily puts a -130 payment and a +130 refund in one series: it inflates
    # the occurrence count, drags the average and the interval with it, and if refunds
    # ever outnumber payments the whole series flips to "expected income".
    groups: dict[tuple[str, str], list[Transaction]] = defaultdict(list)
    for row in rows:
        key = group_key(row)
        if key:
            groups[(key, "credit" if row.amount > 0 else "debit")].append(row)

    found: list[DetectedSeries] = []
    for members in groups.values():
        for cluster in amount_clusters(members, amount_tolerance):
            series = analyse(
                cluster, min_occurrences=min_occurrences, amount_tolerance=amount_tolerance
            )
            if series is not None:
                found.append(series)
    found.sort(key=lambda series: (-series.confidence, -float(series.average_amount)))
    return found


def transactions_for(db: Session, series: RecurringSeries) -> list[Transaction]:
    """The transactions that make up a stored series.

    Selected the same way the detector grouped them - same counterparty, amount inside
    the series' own range - so the list can never disagree with the summary above it.
    """
    if not series.match_key:
        return []
    low, high = Decimal(series.min_amount), Decimal(series.max_amount)
    rows = db.scalars(
        select(Transaction)
        .where(
            or_(
                Transaction.is_internal_transfer.is_(False),
                Transaction.category_id.is_not(None),
            )
        )
        .order_by(Transaction.booking_date.desc())
    )
    return [
        row
        for row in rows
        if group_key(row) == series.match_key and low <= abs(Decimal(row.amount)) <= high
    ]


def _same_series(row: RecurringSeries, series: DetectedSeries) -> bool:
    """Whether a stored row and a freshly detected one are the same real-world series.

    ``series_key`` contains the median amount, so it moves the moment enough new
    transactions shift that median - and then detection produces what looks like a new
    series while the old row, if you confirmed it, lives on beside it. That is exactly
    how this database ended up with two "Zorgplus Zorgverzekeraar" rows over the same amount
    range, the confirmed one stuck on stale figures and the live one unconfirmed.

    Identity is therefore the counterparty, the direction and an overlapping amount
    range - the things that make it the same charge - rather than a key that drifts.
    """
    if row.match_key != series.match_key or not row.match_key:
        return False
    if row.direction != series.direction:
        return False
    return not (row.max_amount < series.min_amount or series.max_amount < row.min_amount)


def refresh(db: Session, **kwargs) -> list[RecurringSeries]:
    """Re-run detection and upsert the results, preserving confirm/dismiss flags."""
    detected = detect(db, **kwargs)
    stored = {row.series_key: row for row in db.scalars(select(RecurringSeries))}
    result: list[RecurringSeries] = []
    found_keys = {series.series_key for series in detected}

    # Re-identify before anything else: a stored row whose key no longer matches but
    # which is plainly the same charge gets adopted, keeping your confirm/dismiss
    # decision with it instead of stranding it on an outdated row.
    claimed: set[int] = set()
    adopted: dict[str, RecurringSeries] = {}
    superseded: dict[str, RecurringSeries] = {}
    for series in detected:
        if series.series_key in stored:
            continue
        for row in stored.values():
            if row.id in claimed or row.series_key in found_keys:
                continue
            if _same_series(row, series):
                claimed.add(row.id)
                adopted[series.series_key] = row
                break

    # Drop series that no longer hold up, so a stale one does not linger forever.
    # Anything you confirmed or dismissed is a decision of yours and stays put.
    for key, row in stored.items():
        if key in found_keys or row.id in claimed:
            continue
        if not (row.is_confirmed or row.is_dismissed):
            db.delete(row)
            continue
        # A confirmed or dismissed row that has been superseded: the same charge is also
        # detected under a newer key, because the median moved. Carry the decision over
        # to the live row and drop this one - otherwise the pair lives on side by side,
        # your confirmation stuck on the stale half. This is the cleanup for orphans
        # that earlier runs already created; the adoption above stops new ones.
        successor = next(
            (
                current
                for current in detected
                if current.series_key in found_keys and _same_series(row, current)
            ),
            None,
        )
        if successor is not None:
            superseded[successor.series_key] = row
            db.delete(row)

    for series in detected:
        row = stored.get(series.series_key) or adopted.get(series.series_key)
        if row is None:
            row = RecurringSeries(series_key=series.series_key)
            db.add(row)
        row.series_key = series.series_key
        # Inherit a decision made on the row this one replaced.
        old = superseded.get(series.series_key)
        if old is not None:
            row.is_confirmed = row.is_confirmed or old.is_confirmed
            row.is_dismissed = row.is_dismissed or old.is_dismissed
        row.match_key = series.match_key
        row.label = series.label
        row.account_id = series.account_id
        row.category_id = series.category_id
        row.counterparty_name = series.counterparty_name
        row.counterparty_iban = series.counterparty_iban
        row.occurrences = series.occurrences
        row.average_amount = series.average_amount
        row.min_amount = series.min_amount
        row.max_amount = series.max_amount
        row.median_interval_days = series.median_interval_days
        row.cadence = series.cadence
        row.direction = series.direction
        row.confidence = series.confidence
        row.first_seen = series.first_seen
        row.last_seen = series.last_seen
        row.next_expected = series.next_expected
        row.detected_at = dt.datetime.now(dt.UTC)
        result.append(row)

    db.flush()
    return result
