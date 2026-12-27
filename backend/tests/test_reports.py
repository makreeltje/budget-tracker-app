import datetime as dt
from decimal import Decimal

from sqlalchemy import select

from app.models import (
    Account,
    Budget,
    Category,
    MatchField,
    MatchType,
    RecurringSeries,
    RuleSuggestion,
    SourceType,
    SuggestionStatus,
    Transaction,
)
from app.seed import seed_categories
from app.services import reports
from app.services.dedup import strong_key, weak_key
from app.services.import_service import import_file
from tests import factories

YEAR = 2024
ZERO = Decimal("0.00")


def _history(db):
    """Three months of the migrated Sheets history, all tagged."""
    seed_categories(db)
    rows = []
    for month in (1, 2, 3):
        rows += [
            [
                "NL43KNAB0000000101",
                f"05-0{month}-{YEAR}",
                "EUR",
                "D",
                "300,00",
                "",
                "",
                f"05-0{month}-{YEAR}",
                "Betaalautomaat",
                f"ALDI {month}00 AMSTERDAM",
                "Boodschappen",
            ],
            [
                "NL43KNAB0000000101",
                f"01-0{month}-{YEAR}",
                "EUR",
                "D",
                "1250,00",
                "NL02RABO0123456789",
                "Hypotheekverstrekker",
                f"01-0{month}-{YEAR}",
                "Periodieke incasso",
                "Hypotheek",
                "Hypotheek",
            ],
            [
                "NL43KNAB0000000101",
                f"25-0{month}-{YEAR}",
                "EUR",
                "C",
                "2600,00",
                "NL02ABNA0123456789",
                "Werkgever B.V.",
                f"25-0{month}-{YEAR}",
                "Overboeking",
                "Salaris",
                "Inkomen",
            ],
        ]
    import_file(db, factories.sheets_csv(rows), "Invoer BANK.csv")
    db.flush()


def _category(db, name) -> Category:
    return db.scalar(select(Category).where(Category.name == name))


def test_spending_is_reported_as_a_positive_number_per_category(db):
    _history(db)
    overview = reports.budget_overview(db, YEAR)
    boodschappen = next(row for row in overview["categories"] if row["name"] == "Boodschappen")
    assert boodschappen["months"][0]["actual"] == Decimal("300.00")
    assert boodschappen["total_actual"] == Decimal("900.00")

    # Income keeps its own direction, so it is positive too.
    inkomen = next(row for row in overview["categories"] if row["name"] == "Inkomen")
    assert inkomen["total_actual"] == Decimal("7800.00")


def test_budget_versus_actual_shows_difference_and_percentage(db):
    _history(db)
    boodschappen = _category(db, "Boodschappen")
    for month in (1, 2, 3):
        db.add(Budget(category_id=boodschappen.id, year=YEAR, month=month, amount=Decimal("400")))
    db.flush()

    overview = reports.budget_overview(db, YEAR)
    row = next(item for item in overview["categories"] if item["name"] == "Boodschappen")
    january = row["months"][0]
    assert january["budget"] == Decimal("400")
    assert january["actual"] == Decimal("300.00")
    assert january["difference"] == Decimal("100.00")  # under budget
    assert january["percentage"] == 75.0
    assert row["total_budget"] == Decimal("1200")
    assert row["difference"] == Decimal("300.00")


def test_default_monthly_budget_fills_months_without_an_explicit_budget(db):
    _history(db)
    boodschappen = _category(db, "Boodschappen")
    boodschappen.default_monthly_budget = Decimal("350")
    db.add(Budget(category_id=boodschappen.id, year=YEAR, month=1, amount=Decimal("500")))
    db.flush()

    overview = reports.budget_overview(db, YEAR)
    row = next(item for item in overview["categories"] if item["name"] == "Boodschappen")
    assert row["months"][0]["budget"] == Decimal("500")  # explicit wins
    assert row["months"][1]["budget"] == Decimal("350")  # default fills the rest
    assert row["total_budget"] == Decimal("500") + Decimal("350") * 11


def test_year_totals_separate_income_from_spending(db):
    _history(db)
    totals = reports.budget_overview(db, YEAR)["totals"]
    assert totals["expense_actual"] == Decimal("4650.00")  # 900 groceries + 3750 mortgage
    assert totals["income_actual"] == Decimal("7800.00")
    assert totals["net"] == Decimal("3150.00")


def test_internal_transfers_are_left_out_of_the_budget(db):
    """Moving 250 euro to my own savings account is not a 250 euro expense."""
    seed_categories(db)
    import_file(db, factories.asn_zip(), "ASN.zip")
    db.flush()
    without = reports.budget_overview(db, 2026)["uncategorised"]
    with_internal = reports.budget_overview(db, 2026, include_internal=True)["uncategorised"]
    assert with_internal["total_expense"] - without["total_expense"] == Decimal("250.00")
    assert with_internal["total_income"] - without["total_income"] == Decimal("250.00")


def test_uncategorised_spending_is_reported_separately(db):
    seed_categories(db)
    import_file(db, factories.knab_xlsx(), "knab.xls")
    db.flush()
    overview = reports.budget_overview(db, 2026)
    # Income and spending are reported apart: an uncategorised salary must not cancel
    # out uncategorised spending.
    assert overview["uncategorised"]["total_expense"] == Decimal("232.72")
    assert overview["uncategorised"]["total_income"] == Decimal("2750.00")


def test_category_breakdown_is_ordered_by_size(db):
    _history(db)
    breakdown = reports.category_breakdown(db, dt.date(YEAR, 1, 1), dt.date(YEAR, 12, 31))
    names = [row["name"] for row in breakdown]
    assert names[0] == "Inkomen"
    assert names.index("Hypotheek") < names.index("Boodschappen")


def test_trend_returns_a_continuous_month_series(db):
    _history(db)
    series = reports.monthly_trend(db, months=6)
    assert len(series) == 6
    assert [row["label"] for row in series] == sorted(row["label"] for row in series)


def test_accounts_are_compared_and_rolled_up_per_bank(db):
    seed_categories(db)
    import_file(db, factories.knab_xlsx(), "knab.xls")
    import_file(db, factories.asn_zip(), "ASN.zip")
    db.flush()

    comparison = reports.account_comparison(db, dt.date(2026, 1, 1), dt.date(2026, 12, 31))
    assert {row["bank"] for row in comparison["banks"]} == {"KNAB", "ASN"}
    knab = next(row for row in comparison["banks"] if row["bank"] == "KNAB")
    assert knab["income"] == Decimal("2750.00")
    assert knab["expense"] == Decimal("232.72")


def _review_series(key: str, *, next_expected: dt.date | None, **flags) -> RecurringSeries:
    return RecurringSeries(
        series_key=key,
        match_key=f"naam:{key}",
        label=key,
        occurrences=4,
        average_amount=Decimal("10.00"),
        min_amount=Decimal("10.00"),
        max_amount=Decimal("10.00"),
        median_interval_days=30,
        cadence="maandelijks",
        direction="debit",
        confidence=Decimal("0.9"),
        next_expected=next_expected,
        **flags,
    )


def test_dashboard_counts_what_is_left_to_review(db):
    # The side nav shows a count next to Terugkerend and Regels, the same way it does
    # for the categorisation inbox (M5, docs/visie.md). Each count has to match what
    # that page itself lists as still open: on Terugkerend the active series you
    # neither confirmed nor ignored, on Regels the "Openstaand" suggestions.
    seed_categories(db)
    category = db.scalar(select(Category))
    today = dt.date.today()
    db.add_all(
        [
            _review_series("open", next_expected=today + dt.timedelta(days=10)),
            _review_series("zonder-datum", next_expected=None),
            _review_series(
                "bevestigd", next_expected=today + dt.timedelta(days=10), is_confirmed=True
            ),
            _review_series(
                "genegeerd", next_expected=today + dt.timedelta(days=10), is_dismissed=True
            ),
            # Missed far more than its own interval: stopped, counts nowhere.
            _review_series("gestopt", next_expected=today - dt.timedelta(days=365)),
        ]
    )
    for pattern, state in [
        ("albert heijn", SuggestionStatus.pending),
        ("jumbo", SuggestionStatus.pending),
        ("aldi", SuggestionStatus.rejected),
        ("lidl", SuggestionStatus.accepted),
    ]:
        db.add(
            RuleSuggestion(
                match_field=MatchField.description,
                match_type=MatchType.contains,
                pattern=pattern,
                category_id=category.id,
                occurrences=3,
                purity=Decimal("0.9"),
                status=state,
            )
        )
    db.flush()

    summary = reports.dashboard(db)
    assert summary["recurring_to_review"] == 2
    assert summary["pending_rule_suggestions"] == 2


def test_dashboard_counts_the_categorisation_inbox(db):
    seed_categories(db)
    import_file(db, factories.knab_xlsx(), "knab.xls")
    db.flush()
    summary = reports.dashboard(db, year=2026, month=2)
    assert summary["uncategorised_count"] == 3
    assert summary["expenses"] == Decimal("232.72")
    assert db.scalar(select(Transaction.id)) is not None


# --------------------------------------------------------------------------------
# Transfers between your own accounts
# --------------------------------------------------------------------------------
def _transfer(
    db,
    source: Account,
    target: Account,
    day: int,
    amount: str,
    category=None,
    category_on: str = "out",
):
    """Book both legs of a transfer, the way both bank exports deliver them.

    ``category_on`` says which leg carries the category: "out" is what a person
    actually does, "both" models the mistake of labelling each side.
    """
    date = dt.date(YEAR, 1, day)
    legs = []
    for index, (account, signed, other) in enumerate(
        ((source, f"-{amount}", target), (target, amount, source))
    ):
        carries = category is not None and (
            category_on == "both" or (category_on == "out") == (index == 0)
        )
        transaction = Transaction(
            account_id=account.id,
            booking_date=date,
            amount=Decimal(signed),
            counterparty_iban=other.iban,
            counterparty_name="J. Jansen",
            description="Eigen overboeking",
            source_type=SourceType.asn_csv,
            is_internal_transfer=True,
            category_id=category.id if carries else None,
            dedup_hash=strong_key(account.iban, date, Decimal(signed), other.iban, None, "", day),
            dedup_weak=weak_key(account.iban, date, Decimal(signed), other.iban, None),
        )
        db.add(transaction)
        legs.append(transaction)
    db.flush()
    return legs


def _accounts(db) -> tuple[Account, Account, Account]:
    daily = Account(iban="NL10ASNB0000000303", bank="ASN", name="Betaal - Dagelijks")
    fixed = Account(iban="NL96ASNB0000000404", bank="ASN", name="Betaal - Vaste Lasten")
    # A savings account is kept out of the budget, so only the leg on a spending
    # account can carry the category.
    savings = Account(iban="NL85ASNB0000000505", bank="ASN", name="Spaar", include_in_budget=False)
    db.add_all([daily, fixed, savings])
    db.flush()
    return daily, fixed, savings


def test_funding_the_fixed_costs_account_is_not_an_expense(db):
    """Money moved to the account the bills are paid from must not be counted.

    The expense happens when the bill leaves that account. Counting the transfer as
    well would book the same euros twice.
    """
    seed_categories(db)
    daily, fixed, _ = _accounts(db)
    _transfer(db, daily, fixed, 1, "2000.00")  # left uncategorised on purpose

    totals = reports.budget_overview(db, YEAR)["totals"]
    assert totals["expense_actual"] == ZERO
    inbox = reports.budget_overview(db, YEAR)["uncategorised"]
    assert inbox["total_expense"] == ZERO
    assert inbox["total_income"] == ZERO


def test_putting_money_aside_counts_once_you_categorise_it(db):
    """Saving is a budget decision, so "Sparen" should show what you set aside."""
    seed_categories(db)
    daily, _, savings = _accounts(db)
    sparen = _category(db, "Sparen")
    _transfer(db, daily, savings, 5, "500.00", category=sparen)

    overview = reports.budget_overview(db, YEAR)
    row = next(item for item in overview["categories"] if item["name"] == "Sparen")
    assert row["total_actual"] == Decimal("500.00")


def test_one_labelled_leg_is_enough_even_with_savings_inside_the_budget(db):
    """Labelling a single leg is what makes this work - not the account setting.

    Excluding savings accounts from the budget is still worth doing, because it keeps
    their own bookings (interest, transfers in) out of the report, but it is not what
    saves you here.
    """
    seed_categories(db)
    daily, _, savings = _accounts(db)
    savings.include_in_budget = True
    db.flush()
    _transfer(db, daily, savings, 5, "500.00", category=_category(db, "Sparen"))

    overview = reports.budget_overview(db, YEAR)
    row = next(item for item in overview["categories"] if item["name"] == "Sparen")
    assert row["total_actual"] == Decimal("500.00")


def test_topping_up_from_savings_reduces_what_you_put_aside(db):
    seed_categories(db)
    daily, _, savings = _accounts(db)
    sparen = _category(db, "Sparen")
    _transfer(db, daily, savings, 5, "500.00", category=sparen)
    # Coming back, the budgeted account is the receiving one, so that leg is labelled.
    _transfer(db, savings, daily, 20, "200.00", category=sparen, category_on="in")

    overview = reports.budget_overview(db, YEAR)
    row = next(item for item in overview["categories"] if item["name"] == "Sparen")
    assert row["total_actual"] == Decimal("300.00")


def test_labelling_both_legs_makes_saving_look_like_zero(db):
    """The trap: label each side of one transfer and they cancel each other out.

    Only the leg on the account you budget from should carry the category.
    """
    seed_categories(db)
    daily, _, savings = _accounts(db)
    savings.include_in_budget = True
    sparen = _category(db, "Sparen")
    _transfer(db, daily, savings, 5, "500.00", category=sparen, category_on="both")
    db.flush()

    overview = reports.budget_overview(db, YEAR)
    row = next(item for item in overview["categories"] if item["name"] == "Sparen")
    assert row["total_actual"] == ZERO


def test_transfers_that_probably_count_twice_are_flagged(db):
    """Categorising a transfer into an account that is itself budgeted double-counts.

    The bill leaving that account will be categorised too, so the same euros land in
    the report twice. Transfers into an account outside the budget are fine.
    """
    seed_categories(db)
    daily, fixed, savings = _accounts(db)
    rekeningen = _category(db, "Rekeningen")
    sparen = _category(db, "Sparen")

    _transfer(db, daily, fixed, 1, "2000.00", category=rekeningen)  # suspicious
    _transfer(db, daily, savings, 5, "500.00", category=sparen)  # intended
    _transfer(db, daily, fixed, 8, "300.00")  # uncategorised, fine

    flagged = list(db.scalars(select(Transaction).where(*reports.double_counted_transfers())))
    assert len(flagged) == 1
    assert flagged[0].amount == Decimal("-2000.00")
    assert flagged[0].account_id == daily.id

    assert reports.dashboard(db, YEAR, 1)["double_counted_transfers"] == 1


def test_nothing_is_flagged_once_the_savings_account_is_excluded(db):
    seed_categories(db)
    daily, _, savings = _accounts(db)
    _transfer(db, daily, savings, 5, "500.00", category=_category(db, "Sparen"))
    assert reports.dashboard(db, YEAR, 1)["double_counted_transfers"] == 0


# --------------------------------------------------------------------------------
# Overview
# --------------------------------------------------------------------------------
def test_the_overview_opens_on_the_newest_month_that_has_data(db):
    """Imports run a month behind, so defaulting to the running calendar month shows
    an empty page that says nothing."""
    _history(db)  # january, february and march of YEAR

    summary = reports.dashboard(db)
    assert (summary["year"], summary["month"]) == (YEAR, 3)
    assert summary["available"] == {"first": f"{YEAR}-01", "last": f"{YEAR}-03"}
    assert summary["expenses"] > ZERO


def test_a_specific_month_can_still_be_asked_for(db):
    _history(db)
    january = reports.dashboard(db, YEAR, 1)
    assert (january["year"], january["month"]) == (YEAR, 1)
    assert january["expenses"] == Decimal("1550.00")  # 300 boodschappen + 1250 hypotheek


def test_the_overview_compares_against_the_month_before(db):
    _history(db)
    february = reports.dashboard(db, YEAR, 2)
    assert february["previous"]["month"] == 1
    assert february["previous"]["expenses"] == Decimal("1550.00")
    assert february["previous"]["income"] == Decimal("2600.00")


def test_an_empty_database_still_produces_an_overview(db):
    seed_categories(db)
    summary = reports.dashboard(db)
    assert summary["available"] is None
    assert summary["expenses"] == ZERO
    assert summary["recent"] == []


def test_budget_progress_lists_only_categories_with_a_budget(db):
    _history(db)
    boodschappen = _category(db, "Boodschappen")
    db.add(Budget(category_id=boodschappen.id, year=YEAR, month=1, amount=Decimal("400")))
    db.flush()

    progress = reports.dashboard(db, YEAR, 1)["budget_progress"]
    assert [row["name"] for row in progress] == ["Boodschappen"]
    assert progress[0]["budget"] == Decimal("400.00")
    assert progress[0]["actual"] == Decimal("300.00")
    assert progress[0]["remaining"] == Decimal("100.00")
    assert progress[0]["percentage"] == 75.0


def test_the_overview_lists_the_newest_transactions_of_that_month(db):
    _history(db)
    recent = reports.dashboard(db, YEAR, 2)["recent"]
    assert recent
    assert all(row["booking_date"].month == 2 for row in recent)
    # Newest first.
    assert recent == sorted(recent, key=lambda row: row["booking_date"], reverse=True)


def test_the_trend_can_end_at_a_month_you_choose(db):
    """Browsing back a few months should not leave the trend running up to today."""
    _history(db)
    series = reports.monthly_trend(db, months=3, end=(YEAR, 3))
    assert [row["label"] for row in series] == [f"{YEAR}-01", f"{YEAR}-02", f"{YEAR}-03"]
    assert series[-1]["expense"] > ZERO


def test_upcoming_rolls_a_stale_expectation_forward(db):
    """next_expected is a snapshot from the last detection run. Once it passes, a
    perfectly regular series used to vanish from "what is coming up" - which quietly
    hid the largest item of all, the monthly salary."""
    from app.models import Direction, RecurringSeries
    from app.services.recurring import expected_on_or_after

    today = dt.date.today()
    db.add(
        RecurringSeries(
            series_key="salaris",
            label="Werkgever",
            average_amount=Decimal("2500.00"),
            min_amount=Decimal("2500.00"),
            max_amount=Decimal("2500.00"),
            median_interval_days=30,
            cadence="maandelijks",
            direction=Direction.credit,
            occurrences=6,
            confidence=0.95,
            # Stale: two intervals ago, as after an import without re-analysing.
            next_expected=today - dt.timedelta(days=60),
        )
    )
    db.flush()

    summary = reports.dashboard(db)
    labels = [row["label"] for row in summary["upcoming"]]
    assert "Werkgever" in labels

    row = next(row for row in summary["upcoming"] if row["label"] == "Werkgever")
    assert row["next_expected"] >= today

    # The helper itself: always the first occurrence on or after the reference date.
    # From 1 Jan in steps of 30: 31 Jan, 2 Mar, 1 Apr - so the first one on or after
    # 5 March is 1 April, not simply "the next month".
    assert expected_on_or_after(dt.date(2026, 1, 1), 30, on=dt.date(2026, 3, 5)) == dt.date(
        2026, 4, 1
    )


def test_expected_on_or_after_leaves_a_future_date_alone(db):
    from app.services.recurring import expected_on_or_after

    future = dt.date(2026, 12, 1)
    assert expected_on_or_after(future, 30, on=dt.date(2026, 11, 1)) == future
    assert expected_on_or_after(None, 30, on=dt.date(2026, 11, 1)) is None
    # No interval to step with: return it unchanged rather than loop forever.
    assert expected_on_or_after(dt.date(2020, 1, 1), 0, on=dt.date(2026, 1, 1)) == dt.date(
        2020, 1, 1
    )


# --------------------------------------------------------------------------------
# Marking an account as savings
# --------------------------------------------------------------------------------
def _savings_account(db) -> Account:
    """A pot you save into: it counts in the budget, but only via the Sparen line."""
    account = Account(
        iban="NL85ASNB0000000505",
        bank="ASN",
        name="Spaar",
        include_in_budget=True,
        is_savings=True,
    )
    db.add(account)
    db.flush()
    return account


def _plain(db, account, day, amount, index=0):
    """A transaction on one account, without bothering with the mirror leg."""
    date = dt.date(YEAR, 1, day)
    row = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=Decimal(amount),
        description="",
        source_type=SourceType.asn_csv,
        dedup_hash=strong_key(account.iban, date, Decimal(amount), None, None, "", index),
        dedup_weak=weak_key(account.iban, date, Decimal(amount), None, None),
    )
    db.add(row)
    db.flush()
    return row


def _sparen_month(overview: dict, month: int) -> Decimal:
    row = next(r for r in overview["categories"] if r["name"] == "Sparen")
    return row["months"][month - 1]["actual"]


def test_money_arriving_on_a_savings_account_counts_as_saved(db):
    seed_categories(db)
    savings = _savings_account(db)
    _plain(db, savings, 5, "300.00", index=1)

    assert _sparen_month(reports.budget_overview(db, YEAR), 1) == Decimal("300.00")


def test_money_leaving_a_savings_account_means_you_saved_less(db):
    """The whole point of the flag: a withdrawal is negative saving, not income."""
    seed_categories(db)
    savings = _savings_account(db)
    _plain(db, savings, 5, "300.00", index=1)
    _plain(db, savings, 20, "-500.00", index=2)

    assert _sparen_month(reports.budget_overview(db, YEAR), 1) == Decimal("-200.00")


def test_a_savings_account_feeds_only_the_sparen_line(db):
    """Whatever category the rows happen to carry, the account decides."""
    seed_categories(db)
    savings = _savings_account(db)
    row = _plain(db, savings, 5, "300.00", index=1)
    row.category_id = _category(db, "Boodschappen").id
    db.flush()

    overview = reports.budget_overview(db, YEAR)
    assert _sparen_month(overview, 1) == Decimal("300.00")
    boodschappen = next(r for r in overview["categories"] if r["name"] == "Boodschappen")
    assert boodschappen["months"][0]["actual"] == ZERO


def test_a_savings_account_stays_out_of_income_and_expenses(db):
    """Moving money to your own savings is neither - counting it would show the same
    euro twice, once on each leg of the transfer."""
    seed_categories(db)
    savings = _savings_account(db)
    _plain(db, savings, 5, "300.00", index=1)
    _plain(db, savings, 6, "-100.00", index=2)

    trend = reports.monthly_trend(db, months=1, end=(YEAR, 1))
    assert trend[0]["income"] == ZERO
    assert trend[0]["expense"] == ZERO


def test_without_the_flag_nothing_changes(db):
    """The flag is opt-in; an ordinary account keeps behaving exactly as before."""
    seed_categories(db)
    account = Account(iban="NL85ASNB0000000505", bank="ASN", name="Spaar", is_savings=False)
    db.add(account)
    db.flush()
    _plain(db, account, 5, "300.00", index=1)

    assert _sparen_month(reports.budget_overview(db, YEAR), 1) == ZERO
    assert reports.monthly_trend(db, months=1, end=(YEAR, 1))[0]["income"] == Decimal("300.00")


def _tx_on(db, account, date):
    row = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=Decimal("-10.00"),
        source_type=SourceType.knab_xls,
        dedup_hash=strong_key(account.iban, date, Decimal("-10.00"), None, None, "", 0),
        dedup_weak=weak_key(account.iban, date, Decimal("-10.00"), None, None),
    )
    db.add(row)
    return row


def test_available_years_covers_the_whole_span_of_the_data(db):
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    db.add(account)
    db.flush()
    this_year = dt.date.today().year
    # Deliberately leaves a hole: nothing at all in this_year - 2.
    _tx_on(db, account, dt.date(this_year - 3, 5, 1))
    _tx_on(db, account, dt.date(this_year - 1, 5, 1))
    db.flush()

    # The empty year is filled in - it is still a year you may want to budget for.
    assert reports.available_years(db) == [this_year, this_year - 1, this_year - 2, this_year - 3]


def test_available_years_offers_the_current_year_before_the_first_import(db):
    assert reports.available_years(db) == [dt.date.today().year]


def test_available_years_includes_a_year_that_is_ahead_of_today(db):
    """A transaction dated next year must not fall off the end of the list."""
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    db.add(account)
    db.flush()
    this_year = dt.date.today().year
    _tx_on(db, account, dt.date(this_year + 1, 1, 15))
    db.flush()

    assert reports.available_years(db) == [this_year + 1, this_year]


def _spend(db, account, date, amount):
    row = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=Decimal(amount),
        source_type=SourceType.knab_xls,
        dedup_hash=strong_key(account.iban, date, Decimal(amount), None, None, "", 0),
        dedup_weak=weak_key(account.iban, date, Decimal(amount), None, None),
    )
    db.add(row)
    return row


def _dashboard_fixture(db):
    """Six full months spending 100 early and 900 late, then a part-month with 200."""
    seed_categories(db)
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    db.add(account)
    db.flush()
    for month in range(1, 7):
        _spend(db, account, dt.date(2026, month, 5), "-100.00")
        _spend(db, account, dt.date(2026, month, 25), "-900.00")
    # July is only filled to the 10th: 200 spent by then, against the 100 a normal
    # month has spent by that point.
    _spend(db, account, dt.date(2026, 7, 5), "-100.00")
    _spend(db, account, dt.date(2026, 7, 10), "-100.00")
    db.flush()
    return account


def test_a_part_month_is_compared_against_the_same_part_of_other_months(db):
    """The bug this fixes: 14 days measured against whole months read as "62% less
    spent" when the like-for-like figure was 95% more."""
    _dashboard_fixture(db)

    result = reports.dashboard(db, year=2026, month=7)

    assert result["period"] == {"day": 10, "days_in_month": 31, "is_partial": True}
    # July so far, not the whole month.
    assert result["expenses"] == Decimal("200.00")
    # A normal month has only spent 100 by the 10th - not the 1000 it ends on.
    assert result["typical"]["expenses"] == Decimal("100.00")
    assert result["typical"]["months"] == 6
    # The month before, cut at the same day, for the same reason.
    assert result["previous"]["expenses"] == Decimal("100.00")


def test_a_complete_month_is_compared_against_whole_months(db):
    _dashboard_fixture(db)

    result = reports.dashboard(db, year=2026, month=6)

    assert result["period"] == {"day": 30, "days_in_month": 30, "is_partial": False}
    assert result["expenses"] == Decimal("1000.00")
    assert result["typical"]["expenses"] == Decimal("1000.00")


def test_the_reference_is_a_median_so_one_freak_month_cannot_set_it(db):
    account = _dashboard_fixture(db)
    # February goes wild. A mean would drag the yardstick up; a median must not move.
    _spend(db, account, dt.date(2026, 2, 6), "-8000.00")
    db.flush()

    result = reports.dashboard(db, year=2026, month=7)

    assert result["typical"]["expenses"] == Decimal("100.00")


def test_there_is_no_reference_when_the_history_is_too_short(db):
    """Better to show nothing than to invent a yardstick from two months."""
    seed_categories(db)
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    db.add(account)
    db.flush()
    _spend(db, account, dt.date(2026, 6, 5), "-100.00")
    _spend(db, account, dt.date(2026, 7, 5), "-200.00")
    db.flush()

    assert reports.dashboard(db, year=2026, month=7)["typical"] is None


def _position_fixture(db, *, opening="5000.00", months=12):
    """A year of complete months: 4000 in, 3000 out, so a 25% savings rate."""
    seed_categories(db)
    account = Account(
        iban="NL43KNAB0000000101",
        bank="KNAB",
        name="KNAB Betaal",
        opening_balance=Decimal(opening),
    )
    db.add(account)
    db.flush()
    for offset in range(months):
        year, month = 2025 + (offset // 12), (offset % 12) + 1
        _spend(db, account, dt.date(year, month, 10), "4000.00")
        _spend(db, account, dt.date(year, month, 20), "-3000.00")
    db.flush()
    return account


def test_the_buffer_is_the_balance_divided_by_a_normal_month(db):
    _position_fixture(db)
    # A month that is still filling up must not drag the monthly cost down.
    _spend(db, _account_of(db), dt.date(2026, 1, 3), "-50.00")
    db.flush()

    result = reports.financial_position(db)

    assert result["monthly_expenses"] == Decimal("3000.00")
    assert result["months"] == 12
    # 5000 opening + 12 x 1000 net = 17000, minus the 50 in the part month.
    assert result["balance"] == Decimal("16950.00")
    assert round(result["months_of_buffer"], 2) == round(16950 / 3000, 2)


def test_the_savings_rate_is_net_over_income(db):
    _position_fixture(db)

    assert round(reports.financial_position(db)["savings_rate"], 4) == 0.25


def test_one_freak_month_does_not_move_either_figure(db):
    account = _position_fixture(db)
    _spend(db, account, dt.date(2025, 6, 15), "-20000.00")
    db.flush()

    result = reports.financial_position(db)

    # The median ignores it, even though the mean would not.
    assert result["monthly_expenses"] == Decimal("3000.00")
    assert round(result["savings_rate"], 4) == 0.25


def test_an_account_without_a_balance_is_reported_rather_than_counted_as_zero(db):
    """A buffer that silently leaves out an account is worse than one that says so."""
    _position_fixture(db)
    unknown = Account(iban="NL10ASNB0000000303", bank="KNAB", name="Zonder beginstand")
    db.add(unknown)
    db.flush()
    _spend(db, unknown, dt.date(2025, 5, 5), "-10.00")
    db.flush()

    result = reports.financial_position(db)

    assert result["accounts_with_balance"] == 1
    assert result["accounts_without_balance"] == 1


def test_there_is_no_position_without_enough_complete_months(db):
    _position_fixture(db, months=2)

    result = reports.financial_position(db)

    assert result["months_of_buffer"] is None
    assert result["savings_rate"] is None
    # The balance is still known, and still worth reporting.
    assert result["balance"] is not None


def _account_of(db):
    return db.scalar(select(Account))


def test_the_projection_measures_the_rest_of_the_month_instead_of_modelling_it(db):
    """The obvious version - spent so far plus the recurring charges still due - was
    measured against eleven real months and came out 40% too low every time, because
    most spending is not a recurring series. This one uses what the same remaining days
    actually cost before."""
    _dashboard_fixture(db)

    result = reports.dashboard(db, year=2026, month=7)

    # 200 spent by the 10th; a normal month spends another 900 after it.
    assert result["expenses"] == Decimal("200.00")
    assert result["projection"]["expenses"] == Decimal("1100.00")
    assert result["projection"]["months"] == 6


def test_a_complete_month_has_nothing_left_to_project(db):
    _dashboard_fixture(db)

    assert reports.dashboard(db, year=2026, month=6)["projection"] is None


def test_the_projection_needs_enough_history_to_measure_against(db):
    seed_categories(db)
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    db.add(account)
    db.flush()
    _spend(db, account, dt.date(2026, 6, 5), "-100.00")
    _spend(db, account, dt.date(2026, 7, 5), "-200.00")
    db.flush()

    assert reports.dashboard(db, year=2026, month=7)["projection"] is None


def test_one_freak_month_does_not_drag_the_projection_with_it(db):
    account = _dashboard_fixture(db)
    _spend(db, account, dt.date(2026, 3, 27), "-9000.00")
    db.flush()

    projection = reports.dashboard(db, year=2026, month=7)["projection"]
    assert projection["expenses"] == Decimal("1100.00")


def _series(db, *, iban, label, low, high, confirmed=False, dismissed=False):
    row = RecurringSeries(
        series_key=f"key-{label}",
        match_key=f"iban:{iban.upper()}",
        label=label,
        occurrences=6,
        average_amount=Decimal((low + high) / 2),
        min_amount=Decimal(low),
        max_amount=Decimal(high),
        median_interval_days=30,
        cadence="maandelijks",
        direction="debit",
        confidence=Decimal("0.95"),
        first_seen=dt.date(2026, 1, 1),
        last_seen=dt.date(2026, 6, 1),
        next_expected=dt.date(2026, 7, 1),
        is_confirmed=confirmed,
        is_dismissed=dismissed,
    )
    db.add(row)
    db.flush()
    return row


def _to(db, account, date, amount, iban):
    row = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=Decimal(amount),
        counterparty_iban=iban,
        source_type=SourceType.knab_xls,
        dedup_hash=strong_key(account.iban, date, Decimal(amount), iban, None, "", 0),
        dedup_weak=weak_key(account.iban, date, Decimal(amount), iban, None),
    )
    db.add(row)
    return row


def _split_fixture(db):
    seed_categories(db)
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="KNAB Betaal")
    db.add(account)
    db.flush()
    _series(db, iban="NL02RABO0123456789", label="Hypotheek", low=990, high=1010)
    for month in (1, 2, 3):
        _to(db, account, dt.date(2026, month, 1), "-1000.00", "NL02RABO0123456789")
        _to(db, account, dt.date(2026, month, 15), "-400.00", "NL86INGB0000000606")
    db.flush()
    return account


def test_a_transaction_in_a_recurring_series_counts_as_fixed(db):
    _split_fixture(db)

    result = reports.fixed_and_variable(db, dt.date(2026, 1, 1), dt.date(2026, 3, 31))

    assert [(row["fixed"], row["variable"]) for row in result["months"]] == [
        (Decimal("1000.00"), Decimal("400.00"))
    ] * 3
    assert result["median_fixed"] == Decimal("1000.00")
    assert result["median_variable"] == Decimal("400.00")
    assert round(result["fixed_share"], 4) == round(1000 / 1400, 4)


def test_an_amount_outside_the_series_range_is_variable(db):
    """Matched the same way the Terugkerend page matches, so the two cannot disagree."""
    account = _split_fixture(db)
    _to(db, account, dt.date(2026, 2, 20), "-5000.00", "NL02RABO0123456789")
    db.flush()

    result = reports.fixed_and_variable(db, dt.date(2026, 2, 1), dt.date(2026, 2, 28))

    assert result["months"][0]["fixed"] == Decimal("1000.00")
    assert result["months"][0]["variable"] == Decimal("5400.00")


def test_a_dismissed_series_stops_making_its_transactions_fixed(db):
    account = _split_fixture(db)
    db.query(RecurringSeries).filter_by(label="Hypotheek").one().is_dismissed = True
    db.flush()

    result = reports.fixed_and_variable(db, dt.date(2026, 1, 1), dt.date(2026, 3, 31))

    assert result["median_fixed"] == ZERO
    assert result["median_variable"] == Decimal("1400.00")
    assert account is not None


def test_the_series_counts_come_along_so_the_page_can_say_how_rough_this_is(db):
    _split_fixture(db)
    _series(db, iban="NL86INGB0000000606", label="Zorg", low=390, high=410, confirmed=True)

    result = reports.fixed_and_variable(db, dt.date(2026, 1, 1), dt.date(2026, 3, 31))

    assert result["series"] == {"total": 2, "confirmed": 1}


def test_a_confirmed_series_counts_as_fixed_whatever_the_amount(db):
    """Confirming is you saying "this is a fixed charge of mine". Second-guessing that
    on a euro figure drops a dynamic energy contract out of its own series the moment
    the bill moves."""
    account = _split_fixture(db)
    series = db.query(RecurringSeries).filter_by(label="Hypotheek").one()
    series.is_confirmed = True
    db.flush()
    _to(db, account, dt.date(2026, 2, 20), "-2500.00", "NL02RABO0123456789")
    db.flush()

    result = reports.fixed_and_variable(db, dt.date(2026, 2, 1), dt.date(2026, 2, 28))

    assert result["months"][0]["fixed"] == Decimal("3500.00")
    assert result["months"][0]["variable"] == Decimal("400.00")


def test_an_unconfirmed_series_is_still_judged_on_the_amount(db):
    """There the range is all the evidence there is that these payments belong together."""
    account = _split_fixture(db)
    _to(db, account, dt.date(2026, 2, 20), "-2500.00", "NL02RABO0123456789")
    db.flush()

    result = reports.fixed_and_variable(db, dt.date(2026, 2, 1), dt.date(2026, 2, 28))

    assert result["months"][0]["fixed"] == Decimal("1000.00")
    assert result["months"][0]["variable"] == Decimal("2900.00")


def test_a_savings_transfer_is_not_also_listed_as_uncategorised(db):
    """It is attributed to Sparen by the account it sits on, so counting it again under
    "Te categoriseren" put the same euros on the budget page twice - which is how a year
    with nothing left to do came to show almost EUR 9.000 outstanding."""
    seed_categories(db)
    spending = Account(iban="NL43KNAB0000000101", bank="KNAB", name="Betaal")
    savings = Account(iban="NL10ASNB0000000303", bank="ASN", name="Spaar", is_savings=True)
    db.add_all([spending, savings])
    db.flush()
    transfer = _spend(db, savings, dt.date(2026, 3, 1), "500.00")
    transfer.is_internal_transfer = True
    db.flush()

    result = reports.budget_overview(db, 2026)

    assert result["uncategorised"]["total_income"] == ZERO
    assert result["uncategorised"]["total_expense"] == ZERO
    sparen = next(row for row in result["categories"] if row["name"] == "Sparen")
    assert sparen["total_actual"] == Decimal("500.00")


def test_a_genuinely_uncategorised_transaction_is_still_listed(db):
    """The exclusion is scoped to savings accounts, not a blanket silence."""
    seed_categories(db)
    spending = Account(iban="NL43KNAB0000000101", bank="KNAB", name="Betaal")
    db.add(spending)
    db.flush()
    _spend(db, spending, dt.date(2026, 3, 1), "-75.00")
    db.flush()

    result = reports.budget_overview(db, 2026)

    assert result["uncategorised"]["total_expense"] == Decimal("75.00")


def _categorise(db, transaction, name):
    transaction.category_id = db.scalar(select(Category.id).where(Category.name == name))
    db.flush()


def test_saving_is_reported_beside_the_spending_rather_than_inside_it(db):
    """It used to be folded into "expenses" with its sign flipped, so putting money aside
    made the budget look better met. Over 2025 that moved the figure by EUR 10.000."""
    seed_categories(db)
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="Betaal")
    db.add(account)
    db.flush()
    _categorise(db, _spend(db, account, dt.date(2026, 2, 1), "-400.00"), "Boodschappen")
    _categorise(db, _spend(db, account, dt.date(2026, 2, 2), "-250.00"), "Beleggen")
    _categorise(db, _spend(db, account, dt.date(2026, 2, 3), "1000.00"), "Inkomen")

    totals = reports.budget_overview(db, 2026)["totals"]

    assert totals["expense_actual"] == Decimal("400.00")
    assert totals["savings_actual"] == Decimal("250.00")
    assert totals["income_actual"] == Decimal("1000.00")
    # Unchanged in meaning: income minus everything that is not income.
    assert totals["net"] == Decimal("350.00")


def test_a_budget_on_a_savings_category_is_not_an_expense_budget(db):
    """Comparing a budget set on expense categories against a figure that also held
    savings meant the two sides were never the same kind of number."""
    seed_categories(db)
    beleggen = db.scalar(select(Category).where(Category.name == "Beleggen"))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    db.add(Budget(category_id=beleggen.id, year=2026, month=1, amount=Decimal("250.00")))
    db.add(Budget(category_id=boodschappen.id, year=2026, month=1, amount=Decimal("350.00")))
    db.flush()

    totals = reports.budget_overview(db, 2026)["totals"]

    assert totals["expense_budget"] == Decimal("350.00")
    assert totals["savings_budget"] == Decimal("250.00")


def test_taking_money_out_of_savings_shows_as_negative_saving(db):
    seed_categories(db)
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="Betaal")
    db.add(account)
    db.flush()
    _categorise(db, _spend(db, account, dt.date(2026, 2, 1), "5200.35"), "Sparen")

    totals = reports.budget_overview(db, 2026)["totals"]

    assert totals["savings_actual"] == Decimal("-5200.35")
    assert totals["expense_actual"] == ZERO
    assert totals["income_actual"] == ZERO


def test_the_overview_leaves_uncategorised_savings_transfers_out_of_recent(db):
    """Regression: `_base_filters` lets an uncategorised transfer on a savings account
    through, because for the totals the account already says it is saving. The recent
    list shares that filter, so both legs of moving money to and from savings showed up
    there - with a "Te categoriseren" label, though nothing about them needs one."""
    seed_categories(db)
    spending = Account(iban="NL10ASNB0000000303", bank="ASN", name="Betaalrekening")
    savings = Account(iban="NL85ASNB0000000505", bank="ASN", name="Spaarrekening", is_savings=True)
    db.add_all([spending, savings])
    db.flush()
    for amount in ("-1000.00", "1500.25"):
        _spend(db, savings, dt.date(2026, 9, 23), amount).is_internal_transfer = True
    groceries = _spend(db, spending, dt.date(2026, 9, 22), "-43.10")
    put_aside = _spend(db, spending, dt.date(2026, 9, 21), "-250.00")
    put_aside.is_internal_transfer = True
    _categorise(db, put_aside, "Sparen")

    recent = reports.dashboard(db, 2026, 9)["recent"]

    # A transfer you gave a category yourself is a budget decision, so it stays.
    assert [row["amount"] for row in recent] == [groceries.amount, put_aside.amount]
    assert recent[0]["bank"] == "ASN"


def test_the_overview_ring_gets_every_spending_category(db):
    """The ring now says "Uitgegeven" in its centre, which must match the "Uitgaven"
    tile. Cut at eight categories, a ninth one's spending was in the tile but not in
    the ring. Folding the tail into "Overig" is the page's job."""
    seed_categories(db)
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="Betaal")
    db.add(account)
    db.flush()
    names = [c.name for c in db.scalars(select(Category).where(Category.kind == "expense"))][:9]
    for day, name in enumerate(names, start=1):
        _categorise(db, _spend(db, account, dt.date(2026, 3, day), f"-{10 * day}.00"), name)

    summary = reports.dashboard(db, 2026, 3)

    spending = [row for row in summary["top_categories"] if row["expense"] > 0]
    assert len(spending) == 9
    assert sum(row["expense"] for row in spending) == summary["expenses"]
