"""Balance chain: current balance per account, and gaps in the chain.

Only ASN carries a balance per transaction. KNAB, and any account with no balance
data, must come back as ``None`` rather than a guess.
"""

import datetime as dt
from decimal import Decimal

from app.models import Account, SourceType, Transaction
from app.services.balances import current_balance, find_balance_gaps
from app.services.dedup import strong_key, weak_key
from app.services.reports import ZERO


def _asn_account(db, iban="NL10ASNB0000000303") -> Account:
    account = Account(iban=iban, bank="ASN", name="ASN Betaal")
    db.add(account)
    db.flush()
    return account


def _knab_account(db) -> Account:
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    db.add(account)
    db.flush()
    return account


def _tx(db, account, day, amount, balance_before, index=0):
    date = dt.date(2026, 6, day)
    row = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=Decimal(amount),
        balance_before=Decimal(balance_before) if balance_before is not None else None,
        source_type=SourceType.asn_csv,
        dedup_hash=strong_key(account.iban, date, Decimal(amount), None, None, "", index),
        dedup_weak=weak_key(account.iban, date, Decimal(amount), None, None),
    )
    db.add(row)
    return row


def test_current_balance_is_derived_from_the_newest_transaction(db):
    account = _asn_account(db)
    _tx(db, account, 1, "-50.00", "1000.00")
    _tx(db, account, 5, "-20.00", "950.00")  # newest: 950.00 - 20.00 = 930.00
    db.flush()

    balance, as_of = current_balance(db, account.id)
    assert balance == Decimal("930.00")
    assert as_of == dt.date(2026, 6, 5)


def test_current_balance_is_none_without_balance_data(db):
    account = _knab_account(db)
    _tx(db, account, 1, "-50.00", None)
    db.flush()

    balance, as_of = current_balance(db, account.id)
    assert balance is None
    assert as_of is None


def test_current_balance_is_none_for_an_account_with_no_transactions(db):
    account = _asn_account(db)
    assert current_balance(db, account.id) == (None, None)


def test_an_unbroken_chain_reports_no_gaps(db):
    account = _asn_account(db)
    _tx(db, account, 1, "-50.00", "1000.00")  # -> 950.00
    _tx(db, account, 2, "-20.00", "950.00")  # -> 930.00
    _tx(db, account, 3, "10.00", "930.00")  # -> 940.00
    db.flush()

    assert find_balance_gaps(db, [account.id]) == []


def test_a_missing_period_shows_up_as_a_gap(db):
    """The exact scenario a missing import would produce: two exports that do not
    connect, with a visible jump in between."""
    account = _asn_account(db)
    _tx(db, account, 1, "-50.00", "1000.00")  # ends at 950.00 on 1 June
    # A chunk of June is never imported; the next known booking is 1 July, and its
    # reported balance does not match what 950.00 minus/plus anything would give.
    _tx(db, account, 5, "-30.00", "500.00", index=1)  # unrelated to the 950.00 above
    db.flush()

    gaps = find_balance_gaps(db, [account.id])
    assert len(gaps) == 1
    gap = gaps[0]
    assert gap["account_id"] == account.id
    assert gap["bank"] == account.bank
    assert gap["after_date"] == dt.date(2026, 6, 1)
    assert gap["before_date"] == dt.date(2026, 6, 5)
    assert gap["expected_balance"] == Decimal("950.00")
    assert gap["actual_balance"] == Decimal("500.00")
    assert gap["difference"] == Decimal("-450.00")


def test_same_day_transactions_are_ordered_correctly(db):
    """Multiple bookings on one day must chain in booking order, not arrival order."""
    account = _asn_account(db)
    _tx(db, account, 10, "-5.00", "100.00", index=0)  # -> 95.00
    _tx(db, account, 10, "-3.00", "95.00", index=1)  # -> 92.00
    _tx(db, account, 10, "-2.00", "92.00", index=2)  # -> 90.00
    db.flush()

    assert find_balance_gaps(db, [account.id]) == []


def test_gaps_are_scoped_to_the_requested_accounts(db):
    broken = _asn_account(db, "NL10ASNB0000000303")
    _tx(db, broken, 1, "-50.00", "1000.00")
    _tx(db, broken, 5, "-30.00", "500.00", index=1)  # a real gap

    healthy = _asn_account(db, "NL96ASNB0000000404")
    _tx(db, healthy, 1, "-10.00", "200.00")
    db.flush()

    assert find_balance_gaps(db, [healthy.id]) == []
    assert len(find_balance_gaps(db, [broken.id])) == 1
    assert len(find_balance_gaps(db, [broken.id, healthy.id])) == 1


def test_knab_accounts_never_produce_gaps(db):
    """No balance data at all means nothing to check - not a permanent false alarm."""
    account = _knab_account(db)
    _tx(db, account, 1, "-50.00", None)
    _tx(db, account, 2, "-20.00", None)
    db.flush()

    assert find_balance_gaps(db, [account.id]) == []


def test_history_forward_fills_a_quiet_day(db):
    """A day with no transaction must repeat the last known balance, not disappear."""
    account = _asn_account(db)
    _tx(db, account, 1, "-50.00", "1000.00")  # -> 950.00 on 1 June
    _tx(db, account, 5, "-20.00", "950.00")  # -> 930.00 on 5 June
    db.flush()

    from app.services.balances import balance_history

    history = balance_history(db, [account.id])
    points = history["accounts"][0]["points"]
    dates = {p["date"]: p["balance"] for p in points}
    assert dates[dt.date(2026, 6, 1)] == Decimal("950.00")
    assert dates[dt.date(2026, 6, 5)] == Decimal("930.00")


def test_history_starts_each_account_on_its_own_first_date(db):
    """Nothing is invented before an account's own history begins."""
    from app.services.balances import balance_history

    early = _asn_account(db, "NL10ASNB0000000303")
    _tx(db, early, 1, "-50.00", "1000.00")  # starts 1 June

    late = _asn_account(db, "NL96ASNB0000000404")
    _tx(db, late, 10, "-20.00", "200.00")  # starts 10 June
    db.flush()

    history = balance_history(db, [early.id, late.id])
    late_series = next(a for a in history["accounts"] if a["account_id"] == late.id)
    assert min(p["date"] for p in late_series["points"]) == dt.date(2026, 6, 10)

    # The combined total on 1 June only reflects the account that has started.
    total_by_date = {p["date"]: p["balance"] for p in history["total"]}
    assert total_by_date[dt.date(2026, 6, 1)] == Decimal("950.00")
    # 950 (early, forward-filled) + 180 (late, starts today)
    assert total_by_date[dt.date(2026, 6, 10)] == Decimal("1130.00")


def test_the_combined_total_sums_every_account_active_on_that_date(db):
    from app.services.balances import balance_history

    first = _asn_account(db, "NL10ASNB0000000303")
    _tx(db, first, 1, "-50.00", "1000.00")  # -> 950.00 on 1 June

    second = _asn_account(db, "NL96ASNB0000000404")
    _tx(db, second, 1, "10.00", "100.00")  # -> 110.00 on 1 June, same day
    db.flush()

    history = balance_history(db, [first.id, second.id])
    total_by_date = {p["date"]: p["balance"] for p in history["total"]}
    assert total_by_date[dt.date(2026, 6, 1)] == Decimal("1060.00")  # 950 + 110


def test_history_excludes_accounts_without_balance_data(db):
    from app.services.balances import accounts_with_balance_data, balance_history

    asn = _asn_account(db)
    _tx(db, asn, 1, "-50.00", "1000.00")
    knab = _knab_account(db)
    _tx(db, knab, 1, "-10.00", None)
    db.flush()

    detected = accounts_with_balance_data(db)
    assert detected == [asn.id]

    history = balance_history(db, [asn.id, knab.id])
    assert [a["account_id"] for a in history["accounts"]] == [asn.id]


# --------------------------------------------------------------------------------
# Opening balance: making a bank that reports no balance chartable anyway
# --------------------------------------------------------------------------------
def test_an_opening_balance_makes_a_knab_account_add_up(db):
    """KNAB reports no balance, so without a starting point there is nothing to chain.
    With one, the balance is that number plus every transaction since."""
    account = _knab_account(db)
    account.opening_balance = Decimal("640.15")
    _tx(db, account, 1, "-140.15", None, index=1)
    _tx(db, account, 2, "-500.00", None, index=2)
    db.flush()

    balance, as_of = current_balance(db, account.id)
    assert balance == Decimal("0.00")  # closed the account, exactly empty
    assert as_of == dt.date(2026, 6, 2)


def test_without_an_opening_balance_a_knab_account_stays_unknown(db):
    """A sum of transactions alone is not a balance - it would silently be wrong for
    any account whose import does not start at its very first transaction."""
    account = _knab_account(db)
    _tx(db, account, 1, "-140.15", None, index=1)
    db.flush()

    assert current_balance(db, account.id) == (None, None)


def test_a_reported_balance_wins_over_an_opening_balance(db):
    """If the bank states the balance itself, that is the better source: it
    self-corrects, while counting up from an opening balance does not."""
    account = _asn_account(db)
    account.opening_balance = Decimal("99999.00")  # deliberately wrong
    _tx(db, account, 1, "10.00", "100.00", index=1)
    db.flush()

    balance, _ = current_balance(db, account.id)
    assert balance == Decimal("110.00")


def test_balance_history_includes_an_account_that_only_has_an_opening_balance(db):
    from app.services.balances import accounts_with_balance_data, balance_history

    account = _knab_account(db)
    account.opening_balance = Decimal("100.00")
    _tx(db, account, 1, "-25.00", None, index=1)
    _tx(db, account, 3, "-25.00", None, index=2)
    db.flush()

    assert account.id in accounts_with_balance_data(db)
    history = balance_history(db, [account.id])
    points = history["accounts"][0]["points"]
    assert [point["balance"] for point in points] == [Decimal("75.00"), Decimal("50.00")]


def test_a_closed_account_stops_being_drawn_once_it_is_empty(db):
    """Forward-filling would otherwise keep an emptied account riding along the bottom
    of the chart forever, adding a line that says nothing."""
    from app.services.balances import balance_history

    closed = _knab_account(db)
    closed.opening_balance = Decimal("100.00")
    open_account = _asn_account(db)
    _tx(db, closed, 1, "-100.00", None, index=1)  # emptied on day 1
    _tx(db, open_account, 1, "50.00", "10.00", index=2)
    _tx(db, open_account, 9, "25.00", "60.00", index=3)  # keeps the axis running
    db.flush()

    history = balance_history(db, [closed.id, open_account.id])
    series = {row["account_name"]: row["points"] for row in history["accounts"]}
    assert series["KNAB Betaal"] == [], "an account emptied on day one has nothing to draw"
    assert len(series["ASN Betaal"]) > 1

    # The combined total is unaffected: a zero balance adds nothing to it.
    assert history["total"][-1]["balance"] == Decimal("85.00")


def test_an_account_that_returns_to_use_after_hitting_zero_keeps_that_stretch(db):
    """Only the tail is trimmed - a dip to zero in the middle is real history."""
    from app.services.balances import balance_history

    account = _knab_account(db)
    account.opening_balance = Decimal("100.00")
    _tx(db, account, 1, "-100.00", None, index=1)  # zero here...
    _tx(db, account, 5, "40.00", None, index=2)  # ...but used again later
    db.flush()

    points = balance_history(db, [account.id])["accounts"][0]["points"]
    assert [point["balance"] for point in points] == [ZERO, Decimal("40.00")]
