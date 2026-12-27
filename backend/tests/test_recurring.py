import datetime as dt
from decimal import Decimal

from sqlalchemy import func, select

from app.models import Account, Category, SourceType, Transaction
from app.seed import seed_categories
from app.services import recurring
from app.services.dedup import strong_key, weak_key


def _account(db) -> Account:
    account = Account(iban="NL10ASNB0000000303", bank="ASN", name="ASN betaalrekening")
    db.add(account)
    db.flush()
    return account


def _add(db, account, date, amount, name, description="", index=0):
    transaction = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=Decimal(amount),
        counterparty_name=name,
        description=description or name,
        source_type=SourceType.asn_csv,
        dedup_hash=strong_key(account.iban, date, Decimal(amount), None, name, description, index),
        dedup_weak=weak_key(account.iban, date, Decimal(amount), None, name),
    )
    db.add(transaction)
    return transaction


def test_monthly_subscription_is_detected(db):
    account = _account(db)
    for month in range(1, 8):
        _add(db, account, dt.date(2026, month, 12), "-10.99", "Spotify AB")
    db.flush()

    series = recurring.detect(db, lookback_days=36500)
    spotify = next(s for s in series if "Spotify" in s.label)
    assert spotify.cadence == "maandelijks"
    assert spotify.occurrences == 7
    assert spotify.average_amount == Decimal("10.99")
    assert spotify.confidence > 0.8
    assert spotify.next_expected > dt.date(2026, 7, 12)


def test_slightly_varying_amounts_and_dates_still_count(db):
    account = _account(db)
    amounts = ["-62.10", "-64.95", "-61.20", "-63.80", "-62.55"]
    days = [3, 1, 4, 2, 3]
    for index, (amount, day) in enumerate(zip(amounts, days, strict=True), start=1):
        _add(db, account, dt.date(2026, index, day), amount, "Energiebedrijf")
    db.flush()

    series = recurring.detect(db, lookback_days=36500)
    energy = next(s for s in series if s.label == "Energiebedrijf")
    assert energy.cadence == "maandelijks"
    assert energy.min_amount == Decimal("61.20")
    assert energy.max_amount == Decimal("64.95")


def test_irregular_spending_is_not_reported_as_recurring(db):
    account = _account(db)
    for day, amount in [(2, "-12.00"), (3, "-88.40"), (19, "-4.10"), (20, "-150.00")]:
        _add(db, account, dt.date(2026, 3, day), amount, None, f"ALDI {day}00 AMSTERDAM")
    db.flush()
    assert not [s for s in recurring.detect(db, lookback_days=36500) if "aldi" in s.label.lower()]


def test_too_few_occurrences_are_ignored(db):
    account = _account(db)
    for month in (1, 2):
        _add(db, account, dt.date(2026, month, 5), "-9.99", "Nieuwe dienst")
    db.flush()
    assert not [s for s in recurring.detect(db, lookback_days=36500) if s.label == "Nieuwe dienst"]


def test_internal_transfers_are_excluded(db):
    account = _account(db)
    for month in range(1, 6):
        transaction = _add(db, account, dt.date(2026, month, 28), "-250.00", "J Jansen")
        transaction.is_internal_transfer = True
    db.flush()
    assert not [s for s in recurring.detect(db, lookback_days=36500) if s.label == "J Jansen"]


def test_refresh_preserves_confirm_and_dismiss_flags(db):
    account = _account(db)
    for month in range(1, 7):
        _add(db, account, dt.date(2026, month, 12), "-10.99", "Spotify AB")
    db.flush()

    first = recurring.refresh(db, lookback_days=36500)
    spotify = next(row for row in first if "Spotify" in row.label)
    spotify.is_dismissed = True
    db.flush()

    _add(db, account, dt.date(2026, 7, 12), "-10.99", "Spotify AB")
    db.flush()
    recurring.refresh(db, lookback_days=36500)

    stored = db.scalar(
        select(recurring.RecurringSeries).where(recurring.RecurringSeries.id == spotify.id)
    )
    assert stored.is_dismissed is True
    assert stored.occurrences == 7


def test_salary_is_detected_too(db):
    seed_categories(db)
    account = _account(db)
    income = db.scalar(select(Category).where(Category.name == "Inkomen"))
    for month in range(1, 7):
        transaction = _add(db, account, dt.date(2026, month, 25), "2750.00", "Werkgever B.V.")
        transaction.category_id = income.id
    db.flush()

    series = recurring.detect(db, lookback_days=36500)
    salary = next(s for s in series if s.label == "Werkgever B.V.")
    assert salary.cadence == "maandelijks"
    assert salary.category_id == income.id


def test_four_weekly_is_not_reported_as_monthly(db):
    """A four-weekly charge walks backwards through the calendar; monthly does not."""
    account = _account(db)
    date = dt.date(2026, 1, 5)
    for _ in range(6):
        _add(db, account, date, "-24.50", "Vierwekelijkse dienst")
        date += dt.timedelta(days=28)
    db.flush()

    series = recurring.detect(db, lookback_days=36500)
    found = next(s for s in series if s.label == "Vierwekelijkse dienst")
    assert found.cadence == "vierwekelijks"


def test_a_subscription_that_moved_bank_stays_one_series(db):
    """The KNAB-to-ASN switch must not split a fixed charge into two subscriptions."""
    old = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB betaalrekening")
    new = _account(db)
    db.add(old)
    db.flush()

    for month in (1, 2, 3):
        _add(db, old, dt.date(2026, month, 12), "-10.99", "Spotify AB", index=month)
    for month in (4, 5, 6, 7):
        _add(db, new, dt.date(2026, month, 12), "-10.99", "Spotify AB", index=month)
    db.flush()
    for row in db.scalars(select(Transaction)):
        row.counterparty_iban = "NL86INGB0000000606"
    db.flush()

    series = [s for s in recurring.detect(db, lookback_days=36500) if "Spotify" in s.label]
    assert len(series) == 1
    assert series[0].occurrences == 7
    assert series[0].cadence == "maandelijks"
    # It is reported on the account it runs on now.
    assert series[0].account_id == new.id


def test_two_spellings_of_one_company_are_one_series(db):
    """Banks are inconsistent about names; the counterparty IBAN is not."""
    account = _account(db)
    for month, name in enumerate(
        ["Voorbeeld Direct Vers.", "Voorbeeld Direct Vers. Voorbeeld Direc"] * 3, start=1
    ):
        transaction = _add(db, account, dt.date(2026, month, 12), "-45.10", name, index=month)
        transaction.counterparty_iban = "NL86INGB0000000606"
    db.flush()

    series = [s for s in recurring.detect(db, lookback_days=36500) if "Voorbeeld" in s.label]
    assert len(series) == 1
    assert series[0].occurrences == 6


def test_refresh_removes_a_series_that_no_longer_holds(db):
    account = _account(db)
    for month in range(1, 7):
        _add(db, account, dt.date(2026, month, 12), "-10.99", "Spotify AB", index=month)
    db.flush()
    assert recurring.refresh(db, lookback_days=36500)

    # Wipe the history: nothing recurring is left to find.
    for row in db.scalars(select(Transaction)):
        db.delete(row)
    db.flush()
    recurring.refresh(db, lookback_days=36500)
    assert db.scalar(select(func.count(recurring.RecurringSeries.id))) == 0


def test_two_payment_streams_to_one_company_are_kept_apart(db):
    """A monthly premium and a yearly settlement to the same insurer are two series.

    Lumped together their amounts look unstable and both would be discarded, losing
    the premium that is obviously recurring.
    """
    account = _account(db)
    for month in range(1, 8):
        transaction = _add(
            db,
            account,
            dt.date(2026, month, 25),
            "-180.25",
            "Zorgplus Zorgverzekeraar N.V.",
            index=month,
        )
        transaction.counterparty_iban = "NL86INGB0000000606"
    for year in (2024, 2025, 2026):
        transaction = _add(
            db,
            account,
            dt.date(year, 3, 19),
            "-2450.10",
            "Zorgplus Zorgverzekeraar N.V.",
            index=year,
        )
        transaction.counterparty_iban = "NL86INGB0000000606"
    db.flush()

    series = [s for s in recurring.detect(db, lookback_days=36500) if "Zorgplus" in s.label]
    assert len(series) == 2
    monthly = next(s for s in series if s.cadence == "maandelijks")
    yearly = next(s for s in series if s.cadence == "jaarlijks")
    assert monthly.occurrences == 7
    assert monthly.average_amount == Decimal("180.25")
    assert yearly.average_amount == Decimal("2450.10")
    assert monthly.series_key != yearly.series_key


def test_a_card_series_is_labelled_with_the_merchant_not_the_raw_description(db):
    account = _account(db)
    for month in range(1, 6):
        _add(
            db,
            account,
            dt.date(2026, month, 12),
            "-24.50",
            None,
            description=f"Kapper Dorpstad Zuid O>Dorpstad 12.0{month}.2026 10U00 KV001",
            index=month,
        )
    db.flush()
    series = recurring.detect(db, lookback_days=36500)
    assert [s.label for s in series] == ["Kapper Dorpstad Zuid"]


def test_repeated_but_rhythmless_spending_is_not_a_fixed_charge(db):
    """Six visits to the same shop at 40-odd day gaps is shopping, not a subscription."""
    account = _account(db)
    date = dt.date(2026, 1, 5)
    for offset in (0, 41, 79, 122, 160, 205):
        _add(db, account, date + dt.timedelta(days=offset), "-30.00", "Tuincentrum", index=offset)
    db.flush()
    assert not [s for s in recurring.detect(db, lookback_days=36500) if s.label == "Tuincentrum"]


def test_the_transactions_behind_a_series_match_its_own_summary(db):
    """The detail list must not disagree with the count shown in the summary."""
    account = _account(db)
    for month in range(1, 8):
        transaction = _add(
            db, account, dt.date(2026, month, 12), "-10.99", "Spotify AB", index=month
        )
        transaction.counterparty_iban = "NL86INGB0000000606"
    # Same counterparty, a different amount: its own series, not part of this one.
    for month in (2, 5):
        other = _add(db, account, dt.date(2026, month, 3), "-99.00", "Spotify AB", index=month + 50)
        other.counterparty_iban = "NL86INGB0000000606"
    db.flush()

    (series,) = [row for row in recurring.refresh(db, lookback_days=36500)]
    rows = recurring.transactions_for(db, series)
    assert series.occurrences == 7
    assert len(rows) == series.occurrences
    assert {abs(row.amount) for row in rows} == {Decimal("10.99")}


def test_a_series_detail_spans_both_accounts_after_a_bank_switch(db):
    old = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    new = _account(db)
    db.add(old)
    db.flush()
    for month in (1, 2, 3):
        t = _add(db, old, dt.date(2026, month, 12), "-10.99", "Spotify AB", index=month)
        t.counterparty_iban = "NL86INGB0000000606"
    for month in (4, 5, 6):
        t = _add(db, new, dt.date(2026, month, 12), "-10.99", "Spotify AB", index=month)
        t.counterparty_iban = "NL86INGB0000000606"
    db.flush()

    (series,) = recurring.refresh(db, lookback_days=36500)
    rows = recurring.transactions_for(db, series)
    assert len(rows) == 6
    assert {row.account_id for row in rows} == {old.id, new.id}


def test_a_series_records_whether_money_goes_out_or_comes_in(db):
    """Amounts are stored unsigned, so without this a salary and a bill of the same
    size are indistinguishable in any list that shows them."""
    account = _account(db)
    for month in range(1, 7):
        _add(db, account, dt.date(2026, month, 25), "2750.00", "Werkgever B.V.", index=month)
        _add(db, account, dt.date(2026, month, 12), "-10.99", "Spotify AB", index=month + 40)
    db.flush()

    series = {s.label: s for s in recurring.detect(db, lookback_days=36500)}
    assert series["Werkgever B.V."].direction == "credit"
    assert series["Spotify AB"].direction == "debit"


def test_money_coming_back_is_not_an_occurrence_of_the_charge(db):
    """A welcome bonus or a yearly settlement from a supplier is not a payment to it.

    Clustering sorts on the *absolute* amount, so without splitting on direction first a
    -130 payment and a +130 refund land in one series: it inflates the occurrence count,
    drags the average and the interval with it, and once refunds outnumber payments the
    whole series flips to "expected income".
    """
    account = _account(db)
    for month in range(1, 8):
        _add(db, account, dt.date(2026, month, 10), "-130.00", "Voorbeeld Energie B.V.")
    # Two refunds of the same size, months apart.
    _add(db, account, dt.date(2026, 3, 20), "130.00", "Voorbeeld Energie B.V.", index=1)
    _add(db, account, dt.date(2026, 6, 20), "130.00", "Voorbeeld Energie B.V.", index=2)
    db.flush()

    series = recurring.detect(db, lookback_days=36500)

    charge = [row for row in series if row.direction == "debit"]
    assert len(charge) == 1
    assert charge[0].occurrences == 7  # the seven payments, not nine
    assert charge[0].min_amount == Decimal("130.00")


def test_a_confirmed_series_keeps_its_confirmation_when_the_median_moves(db):
    """``series_key`` holds the median amount, so it shifts as data arrives. Before this,
    that produced a second row and left the confirmation stranded on the stale one."""
    account = _account(db)
    for month in range(1, 7):
        _add(db, account, dt.date(2026, month, 5), "-180.00", "Zorgplus Zorgverzekeraar N.V.")
    db.flush()
    stored = recurring.refresh(db, lookback_days=36500)
    assert len(stored) == 1
    stored[0].is_confirmed = True
    original_key = stored[0].series_key
    db.flush()

    # The premium goes up. Enough months of it to move the median, and therefore the key.
    for month in range(7, 13):
        _add(db, account, dt.date(2026, month, 5), "-194.00", "Zorgplus Zorgverzekeraar N.V.")
    for month in range(1, 3):
        _add(db, account, dt.date(2027, month, 5), "-194.00", "Zorgplus Zorgverzekeraar N.V.")
    db.flush()
    after = recurring.refresh(db, lookback_days=36500)

    rows = list(db.scalars(select(recurring.RecurringSeries)))
    assert len(rows) == 1, "a drifting median must not spawn a second row"
    assert rows[0].is_confirmed is True
    assert rows[0].series_key != original_key
    assert after[0].id == rows[0].id


def test_a_stranded_confirmation_is_carried_over_to_the_live_series(db):
    """Cleanup for pairs an earlier build already created: the confirmed half is stale
    and the live half is unconfirmed, both for the same charge."""
    account = _account(db)
    for month in range(1, 7):
        _add(db, account, dt.date(2026, month, 5), "-180.00", "Zorgplus Zorgverzekeraar N.V.")
    db.flush()
    live = recurring.refresh(db, lookback_days=36500)[0]
    stale = recurring.RecurringSeries(
        series_key="oude-sleutel",
        match_key=live.match_key,
        label=live.label,
        occurrences=6,
        average_amount=Decimal("180.00"),
        min_amount=Decimal("179.00"),
        max_amount=Decimal("181.00"),
        median_interval_days=30,
        cadence="maandelijks",
        direction="debit",
        confidence=Decimal("0.9"),
        first_seen=dt.date(2026, 1, 5),
        last_seen=dt.date(2026, 6, 5),
        next_expected=dt.date(2026, 7, 5),
        is_confirmed=True,
    )
    db.add(stale)
    db.flush()

    recurring.refresh(db, lookback_days=36500)

    rows = list(db.scalars(select(recurring.RecurringSeries)))
    assert len(rows) == 1
    assert rows[0].is_confirmed is True


def test_a_series_that_has_stopped_is_no_longer_expected(db):
    """Rolling a stale expectation forward has to end somewhere. Without a limit a
    subscription cancelled a year and a half ago still gets a date next week."""
    monthly = 30
    start = dt.date(2026, 1, 1)

    # Late, but plausibly just late: stepped on by whole intervals from the stored date.
    assert recurring.expected_on_or_after(start, monthly, on=dt.date(2026, 2, 15)) == dt.date(
        2026, 3, 2
    )
    # Three missed turns is still forgiven.
    assert recurring.expected_on_or_after(start, monthly, on=dt.date(2026, 3, 20)) is not None
    # Far beyond that it has stopped, and "nothing expected" is the honest answer.
    assert recurring.expected_on_or_after(start, monthly, on=dt.date(2027, 6, 1)) is None


def test_an_unstopped_series_is_untouched_by_the_limit(db):
    """A date still in the future must come back exactly as stored."""
    assert recurring.expected_on_or_after(
        dt.date(2026, 10, 1), 30, on=dt.date(2026, 9, 14)
    ) == dt.date(2026, 10, 1)
