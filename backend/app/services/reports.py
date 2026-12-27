"""Reporting: budget vs. actual, per-category trends and account comparisons.

Sign convention: transactions are stored signed (expenses negative). Reports convert
to a *directional* amount so numbers read the way the old spreadsheet did - spending
on an expense category is a positive number, as is income on an income category.
"""

from __future__ import annotations

import calendar
import datetime as dt
from decimal import Decimal

from sqlalchemy import Select, case, func, or_, select
from sqlalchemy.orm import Session

from app.models import (
    Account,
    Budget,
    Category,
    RecurringSeries,
    RuleSuggestion,
    SuggestionStatus,
    Transaction,
)
from app.services.colors import effective_colors
from app.services.recurring import expected_on_or_after

ZERO = Decimal("0.00")


def double_counted_transfers() -> list:
    """Conditions for an internal transfer that probably counts twice.

    Categorising a transfer is right when the money leaves your budget for good -
    into savings, say. It is wrong when the receiving account is itself part of your
    budget: the real expense will be booked again when the bill leaves that account.

    Both sides have to be budgeted for the problem to exist. The mirror leg sitting on
    an excluded savings account never reaches a report, so it is not a risk even though
    its counterparty is budgeted.
    """
    budgeted = select(Account.id).where(Account.include_in_budget.is_(True))
    return [
        Transaction.is_internal_transfer.is_(True),
        Transaction.category_id.is_not(None),
        Transaction.account_id.in_(budgeted),
        Transaction.counterparty_iban.in_(
            select(Account.iban).where(Account.include_in_budget.is_(True))
        ),
    ]


def money(value: object) -> Decimal:
    """Normalise any amount to two decimals.

    Every amount leaving this module goes through here so the API always emits the
    same shape ("0.00", never "0" or "-0.00") regardless of what the aggregate
    happened to return.
    """
    amount = Decimal(value if value is not None else 0).quantize(ZERO)
    return ZERO if amount == 0 else amount


def directional(kind: str, total: object) -> Decimal:
    """Positive means 'as expected for this category kind'.

    Spending on an expense category and income on an income category both come out
    positive, which is how the old spreadsheet read.
    """
    amount = money(total)
    return amount if kind == "income" else money(-amount)


def savings_amount():
    """Amount signed from the saver's point of view, for accounts marked ``is_savings``.

    On a savings account money arriving *is* the saving, and money leaving means you
    saved less that month. That is the opposite of every other account, where money
    leaving is the spend. Flipping the sign here lets the existing ``directional()``
    convention for the "Sparen" category produce the right number without a second
    code path: inflow +300 becomes -300, which directional() turns back into +300 saved.
    """
    return case(
        (Account.is_savings.is_(True), -Transaction.amount),
        else_=Transaction.amount,
    )


def _base_filters(
    query: Select,
    *,
    include_internal: bool,
    account_ids: list[int] | None,
    budget_accounts_only: bool,
    exclude_savings: bool = False,
) -> Select:
    query = query.join(Account, Account.id == Transaction.account_id)
    if exclude_savings:
        # Cashflow views only. Moving money to your own savings is not an expense, and
        # taking it back is not income - counting it as either would show the same euro
        # twice, once on each leg of the transfer.
        query = query.where(Account.is_savings.is_(False))
    if not include_internal:
        # Moving money between your own accounts is not spending, so by default it
        # stays out. Giving such a transfer a category is an explicit statement that
        # it *is* a budget decision - putting money aside under "Sparen", say - and
        # then it counts. Only one leg should carry that category: switch off
        # "meetellen in budget" on the savings account so its mirror leg is ignored.
        query = query.where(
            or_(
                Transaction.is_internal_transfer.is_(False),
                Transaction.category_id.is_not(None),
                # On a savings account the transfer *is* the saving, so it must not be
                # filtered out for lacking a category - the account already says what it
                # means. Its mirror leg on the spending account stays excluded, so the
                # amount is still only counted once.
                Account.is_savings.is_(True),
            )
        )
    if budget_accounts_only:
        query = query.where(Account.include_in_budget.is_(True))
    if account_ids:
        query = query.where(Transaction.account_id.in_(account_ids))
    return query


def spend_matrix(
    db: Session,
    year: int,
    *,
    include_internal: bool = False,
    account_ids: list[int] | None = None,
    budget_accounts_only: bool = True,
) -> dict[tuple[int | None, int], Decimal]:
    """``{(category_id, month): signed_total}`` for one calendar year."""
    # On a savings account the account itself says what happened, whatever category the
    # rows carry: everything arriving is saving. So those rows are attributed to the
    # "Sparen" category and signed with savings_amount().
    savings_category = select(Category.id).where(Category.name == "Sparen").scalar_subquery()
    effective_category = case(
        (Account.is_savings.is_(True), savings_category),
        else_=Transaction.category_id,
    )
    query = select(
        effective_category.label("category_id"),
        func.extract("month", Transaction.booking_date).label("month"),
        func.sum(savings_amount()).label("total"),
    ).where(func.extract("year", Transaction.booking_date) == year)
    query = _base_filters(
        query,
        include_internal=include_internal,
        account_ids=account_ids,
        budget_accounts_only=budget_accounts_only,
    ).group_by(effective_category, "month")

    return {(row.category_id, int(row.month)): money(row.total) for row in db.execute(query)}


def budget_overview(
    db: Session,
    year: int,
    *,
    include_internal: bool = False,
    account_ids: list[int] | None = None,
    include_archived: bool = False,
) -> dict:
    """Budgeted vs. actual per category per month, with year totals and differences.

    This is the app's replacement for the 'Overzicht Financien' tab.
    """
    category_query = select(Category).order_by(Category.sort_order, Category.name)
    if not include_archived:
        category_query = category_query.where(Category.is_archived.is_(False))
    categories = list(db.scalars(category_query))
    colors = effective_colors(list(db.scalars(select(Category))))
    matrix = spend_matrix(db, year, include_internal=include_internal, account_ids=account_ids)

    budget_rows = db.execute(
        select(Budget.category_id, Budget.month, Budget.amount).where(Budget.year == year)
    )
    budgets = {(row.category_id, row.month): money(row.amount) for row in budget_rows}

    result_categories = []
    for category in categories:
        months = []
        total_budget = ZERO
        total_actual = ZERO
        for month in range(1, 13):
            budget = budgets.get((category.id, month))
            if budget is None and category.default_monthly_budget is not None:
                budget = money(category.default_monthly_budget)
            actual = directional(category.kind, matrix.get((category.id, month), ZERO))
            if budget is not None:
                total_budget += budget
            total_actual += actual
            months.append(
                {
                    "month": month,
                    "budget": budget,
                    "actual": actual,
                    "difference": money(budget - actual) if budget is not None else None,
                    "percentage": _percentage(actual, budget),
                }
            )
        result_categories.append(
            {
                "category_id": category.id,
                "name": category.name,
                "kind": category.kind,
                "color": colors.get(category.id),
                "months": months,
                "total_budget": money(total_budget),
                "total_actual": money(total_actual),
                "difference": money(total_budget - total_actual),
                "percentage": _percentage(total_actual, total_budget),
            }
        )

    # Uncategorised transactions have no category kind, so income and spending are
    # reported separately rather than netted against each other.
    inbox = _uncategorised_by_month(
        db, year, include_internal=include_internal, account_ids=account_ids
    )

    return {
        "year": year,
        "categories": result_categories,
        "uncategorised": {
            "months": inbox,
            "total_expense": money(sum((row["expense"] for row in inbox), ZERO)),
            "total_income": money(sum((row["income"] for row in inbox), ZERO)),
        },
        "totals": _year_totals(result_categories),
    }


def _uncategorised_by_month(
    db: Session,
    year: int,
    *,
    include_internal: bool,
    account_ids: list[int] | None,
) -> list[dict]:
    query = select(
        func.extract("month", Transaction.booking_date).label("month"),
        func.sum(func.greatest(Transaction.amount, 0)).label("income"),
        func.sum(func.least(Transaction.amount, 0)).label("expense"),
    ).where(
        func.extract("year", Transaction.booking_date) == year,
        Transaction.category_id.is_(None),
    )
    query = _base_filters(
        query,
        include_internal=include_internal,
        account_ids=account_ids,
        budget_accounts_only=True,
        # Everything on an account marked as savings is attributed to Sparen by
        # spend_matrix, whether it carries a category or not - the account already says
        # what it means. Counting those same rows here as well put them on the page
        # twice: once under Sparen and once under "Te categoriseren", which is how a
        # fully categorised year came to show almost EUR 9.000 still to do.
        exclude_savings=True,
    ).group_by("month")

    totals = {
        int(row.month): (money(row.income), money(-money(row.expense))) for row in db.execute(query)
    }
    return [
        {
            "month": month,
            "income": totals.get(month, (ZERO, ZERO))[0],
            "expense": totals.get(month, (ZERO, ZERO))[1],
        }
        for month in range(1, 13)
    ]


def _percentage(actual: Decimal, budget: Decimal | None) -> float | None:
    if budget is None or budget == 0:
        return None
    return round(float(actual / budget) * 100, 1)


def _year_totals(categories: list[dict]) -> dict:
    """Three separate totals, one per kind of category.

    Expenses used to be "everything that is not income", which quietly folded saving and
    borrowing into the spending figure - with the sign flipped, because `directional`
    counts money going into a pot as positive and money coming out as negative. The
    effect was not small: over 2025 it moved "Werkelijk (uitgaven)" by EUR 10.000 and
    made the budget look comfortably met while the actual spending was well over it. And
    it compared a budget set on expense categories alone against a figure that also held
    savings, so the two sides were never the same kind of number.
    """

    def total(kind: str, field: str) -> Decimal:
        return sum((row[field] for row in categories if row["kind"] == kind), ZERO)

    expense_budget = total("expense", "total_budget")
    expense_actual = total("expense", "total_actual")
    savings_budget = total("savings", "total_budget")
    savings_actual = total("savings", "total_actual")
    income_budget = total("income", "total_budget")
    income_actual = total("income", "total_actual")
    months = [ZERO] * 12
    for row in categories:
        if row["kind"] != "expense":
            continue
        for month_row in row["months"]:
            months[month_row["month"] - 1] += month_row["actual"]
    return {
        "expense_budget": money(expense_budget),
        "expense_actual": money(expense_actual),
        "expense_difference": money(expense_budget - expense_actual),
        # Positive means you put money aside on balance; negative means you took more
        # out than you put in.
        "savings_budget": money(savings_budget),
        "savings_actual": money(savings_actual),
        "income_budget": money(income_budget),
        "income_actual": money(income_actual),
        # Unchanged in value: this is still income minus everything that is not income,
        # now that the two halves of "not income" are reported separately.
        "net": money(income_actual - expense_actual - savings_actual),
        "expense_by_month": [
            {"month": index + 1, "actual": money(value)} for index, value in enumerate(months)
        ],
    }


def category_breakdown(
    db: Session,
    date_from: dt.date,
    date_to: dt.date,
    *,
    include_internal: bool = False,
    account_ids: list[int] | None = None,
) -> list[dict]:
    """Totals per category over a period, largest first."""
    query = select(
        Transaction.category_id,
        Category.name,
        Category.kind,
        Category.color,
        func.sum(Transaction.amount).label("total"),
        func.sum(func.greatest(Transaction.amount, 0)).label("income"),
        func.sum(func.least(Transaction.amount, 0)).label("expense"),
        func.count(Transaction.id).label("count"),
    ).outerjoin(Category, Category.id == Transaction.category_id)
    query = _base_filters(
        query,
        include_internal=include_internal,
        account_ids=account_ids,
        budget_accounts_only=True,
        exclude_savings=True,
    ).where(Transaction.booking_date.between(date_from, date_to))
    query = query.group_by(Transaction.category_id, Category.name, Category.kind, Category.color)

    colors = effective_colors(list(db.scalars(select(Category))))
    rows = []
    for row in db.execute(query):
        kind = row.kind or "expense"
        rows.append(
            {
                "category_id": row.category_id,
                "name": row.name or "Te categoriseren",
                "kind": kind,
                "color": colors.get(row.category_id),
                "total": directional(kind, row.total),
                "income": money(row.income),
                "expense": money(-money(row.expense)),
                "count": row.count,
            }
        )
    rows.sort(key=lambda item: item["total"], reverse=True)
    return rows


def monthly_trend(
    db: Session,
    months: int = 24,
    *,
    include_internal: bool = False,
    account_ids: list[int] | None = None,
    end: tuple[int, int] | None = None,
) -> list[dict]:
    """Income, expenses and net per month, ending at ``end`` (default: this month).

    The end month is adjustable so a trend can line up with the month being viewed;
    browsing back through history and still seeing a trend that runs to today would
    not match what the rest of the page says.
    """
    today = dt.date.today()
    end_year, end_month = end or (today.year, today.month)
    start_year, start_month = _shift_month(end_year, end_month, -(months - 1))
    start = dt.date(start_year, start_month, 1)

    query = select(
        func.extract("year", Transaction.booking_date).label("year"),
        func.extract("month", Transaction.booking_date).label("month"),
        func.sum(func.greatest(Transaction.amount, 0)).label("income"),
        func.sum(func.least(Transaction.amount, 0)).label("expense"),
    ).where(Transaction.booking_date >= start)
    query = _base_filters(
        query,
        include_internal=include_internal,
        account_ids=account_ids,
        budget_accounts_only=True,
        exclude_savings=True,
    ).group_by("year", "month")

    by_period = {
        (int(row.year), int(row.month)): (money(row.income), money(row.expense))
        for row in db.execute(query)
    }

    series = []
    year, month = start_year, start_month
    for _ in range(months):
        income, expense = by_period.get((year, month), (ZERO, ZERO))
        series.append(
            {
                "year": year,
                "month": month,
                "label": f"{year}-{month:02d}",
                "income": money(income),
                "expense": money(-expense),
                "net": money(income + expense),
            }
        )
        year, month = _shift_month(year, month, 1)
    return series


def account_comparison(
    db: Session, date_from: dt.date, date_to: dt.date, *, include_internal: bool = False
) -> dict:
    """Totals per account and rolled up per bank."""
    query = select(
        Account.id,
        Account.iban,
        Account.name,
        Account.bank,
        func.sum(func.greatest(Transaction.amount, 0)).label("income"),
        func.sum(func.least(Transaction.amount, 0)).label("expense"),
        func.count(Transaction.id).label("count"),
    )
    query = _base_filters(
        query, include_internal=include_internal, account_ids=None, budget_accounts_only=False
    ).where(Transaction.booking_date.between(date_from, date_to))
    query = query.group_by(Account.id, Account.iban, Account.name, Account.bank)

    accounts = []
    banks: dict[str, dict] = {}
    for row in db.execute(query):
        entry = {
            "account_id": row.id,
            "iban": row.iban,
            "name": row.name,
            "bank": row.bank,
            "income": money(row.income),
            "expense": money(-money(row.expense)),
            "net": money(money(row.income) + money(row.expense)),
            "count": row.count,
        }
        accounts.append(entry)
        bank = banks.setdefault(
            row.bank, {"bank": row.bank, "income": ZERO, "expense": ZERO, "net": ZERO, "count": 0}
        )
        bank["income"] = money(bank["income"] + entry["income"])
        bank["expense"] = money(bank["expense"] + entry["expense"])
        bank["net"] = money(bank["net"] + entry["net"])
        bank["count"] += entry["count"]

    accounts.sort(key=lambda item: item["name"])
    return {"accounts": accounts, "banks": sorted(banks.values(), key=lambda item: item["bank"])}


def _month_budget(db: Session, year: int, month: int) -> Decimal:
    """Budgeted spending for one month: explicit amounts, with the per-category
    default filling in the months you did not set separately."""
    explicit = money(
        db.scalar(
            select(func.sum(Budget.amount))
            .join(Category, Category.id == Budget.category_id)
            .where(Budget.year == year, Budget.month == month, Category.kind != "income")
        )
    )
    fallback = money(
        db.scalar(
            select(func.sum(Category.default_monthly_budget)).where(
                Category.kind != "income",
                Category.is_archived.is_(False),
                Category.default_monthly_budget.is_not(None),
                ~Category.id.in_(
                    select(Budget.category_id).where(Budget.year == year, Budget.month == month)
                ),
            )
        )
    )
    return money(explicit + fallback)


def month_range(db: Session) -> tuple[tuple[int, int], tuple[int, int]] | None:
    """First and last month that hold a transaction, or None on an empty database."""
    row = db.execute(
        select(func.min(Transaction.booking_date), func.max(Transaction.booking_date))
    ).first()
    if not row or row[0] is None:
        return None
    return (row[0].year, row[0].month), (row[1].year, row[1].month)


def _budget_progress(db: Session, year: int, month: int, breakdown: list[dict]) -> list[dict]:
    """Categories that carry a budget this month, with how far you are into it."""
    spent = {row["category_id"]: row["expense"] for row in breakdown}
    budgets = {
        row.category_id: money(row.amount)
        for row in db.execute(
            select(Budget.category_id, Budget.amount).where(
                Budget.year == year, Budget.month == month
            )
        )
    }
    categories = list(
        db.scalars(
            select(Category)
            .where(Category.is_archived.is_(False), Category.kind != "income")
            .order_by(Category.sort_order, Category.name)
        )
    )
    colors = effective_colors(list(db.scalars(select(Category))))

    rows = []
    for category in categories:
        budget = budgets.get(category.id)
        if budget is None and category.default_monthly_budget is not None:
            budget = money(category.default_monthly_budget)
        if budget is None or budget == 0:
            continue
        actual = money(spent.get(category.id, ZERO))
        rows.append(
            {
                "category_id": category.id,
                "name": category.name,
                "color": colors.get(category.id),
                "budget": budget,
                "actual": actual,
                "remaining": money(budget - actual),
                "percentage": _percentage(actual, budget),
            }
        )
    # Whatever is closest to running out is the most worth seeing first.
    rows.sort(key=lambda row: row["percentage"] or 0, reverse=True)
    return rows


def _recurring_to_review(db: Session) -> int:
    """Series still waiting for a decision: neither confirmed nor ignored, and not
    stopped. Stopped the same way Terugkerend decides it (``api/recurring._out``), so
    the count in the side nav matches what that page's Actief tab leaves to do."""
    today = dt.date.today()
    rows = db.scalars(
        select(RecurringSeries).where(
            RecurringSeries.is_confirmed.is_(False),
            RecurringSeries.is_dismissed.is_(False),
        )
    )
    return sum(
        1
        for row in rows
        if row.next_expected is None
        or expected_on_or_after(row.next_expected, row.median_interval_days, on=today) is not None
    )


def _upcoming(db: Session, days: int = 45, limit: int = 7) -> list[dict]:
    """Recurring charges expected soon. Always relative to today, not to the month
    being viewed - it answers "what is still coming", not "what happened"."""
    today = dt.date.today()
    horizon = today + dt.timedelta(days=days)
    # Filtered in Python, not SQL, because the stored next_expected goes stale: it is a
    # snapshot from the last detection run, so a perfectly regular series drops out of
    # this list the moment its date passes. expected_on_or_after steps it forward on the
    # series' own interval instead - without that, a monthly salary disappears from
    # "what is coming up" until someone re-runs the analysis.
    candidates = db.scalars(
        select(RecurringSeries).where(
            RecurringSeries.is_dismissed.is_(False),
            RecurringSeries.next_expected.is_not(None),
        )
    )
    upcoming = []
    for row in candidates:
        expected = expected_on_or_after(row.next_expected, row.median_interval_days, on=today)
        if expected is None or expected > horizon:
            continue
        upcoming.append((expected, row))
    upcoming.sort(key=lambda pair: (pair[0], pair[1].id))

    categories = {row.id: row.name for row in db.scalars(select(Category))}
    return [
        {
            "id": row.id,
            "label": row.label,
            "amount": money(row.average_amount),
            "next_expected": expected,
            "cadence": row.cadence,
            "direction": row.direction,
            "category_name": categories.get(row.category_id),
        }
        for expected, row in upcoming[:limit]
    ]


def _recent(db: Session, date_from: dt.date, date_to: dt.date, limit: int = 8) -> list[dict]:
    """The newest transactions in the month on screen."""
    query = select(Transaction, Account.name, Account.bank, Category.name).outerjoin(
        Category, Category.id == Transaction.category_id
    )
    query = (
        _base_filters(query, include_internal=False, account_ids=None, budget_accounts_only=False)
        .where(Transaction.booking_date.between(date_from, date_to))
        # `_base_filters` keeps an uncategorised transfer on a savings account, because
        # for the totals the account already says it is saving. In a list of what
        # happened it is only money moving between your own accounts, and it read as
        # something still to categorise.
        .where(
            or_(Transaction.is_internal_transfer.is_(False), Transaction.category_id.is_not(None))
        )
    )
    rows = db.execute(
        query.order_by(Transaction.booking_date.desc(), Transaction.id.desc()).limit(limit)
    ).all()
    return [
        {
            "id": transaction.id,
            "booking_date": transaction.booking_date,
            "description": transaction.counterparty_name or transaction.description or "—",
            "amount": money(transaction.amount),
            "account_name": account_name,
            "bank": bank,
            "category_name": category_name,
        }
        for transaction, account_name, bank, category_name in rows
    ]


POSITION_MONTHS = 12
# Below this the median is a guess dressed as a figure.
POSITION_MINIMUM = 3


def financial_position(db: Session, months: int = POSITION_MONTHS) -> dict:
    """Where you stand, as opposed to how one month went.

    Two figures an adviser asks for before anything else, neither of which the app
    could show:

    - **Buffer**, in months. What is on your accounts divided by what a normal month
      costs. Expressed in months rather than euros because that is the unit the answer
      lives in: "three months" means something, "EUR 10.500" does not without doing the
      division yourself.
    - **Savings rate**. Net as a share of income. The one number every rule of thumb in
      personal finance is written in.

    Both are deliberately month-independent - they do not change when you page through
    months on the dashboard - and both use the median over complete months, so a single
    holiday or tax bill cannot set the yardstick.
    """
    newest = month_range(db)
    if newest is None:
        return _empty_position()

    # Complete months only: the month the newest transaction sits in is still filling up,
    # and a part month would understate the cost of living and overstate the buffer.
    latest_year, latest_month = newest[1]
    complete = [_shift_month(latest_year, latest_month, -offset) for offset in range(1, months + 1)]
    totals = _totals_by_month(db, complete, cutoff_day=None)
    found = [totals[key] for key in complete if key in totals]

    balance, accounts_with, accounts_without = _liquid_balance(db)

    if len(found) < POSITION_MINIMUM:
        return _empty_position(
            balance=balance, accounts_with=accounts_with, accounts_without=accounts_without
        )

    monthly_expenses = _median([expenses for _, expenses in found])
    # A rate needs an income to be a share of. Months without one say nothing about a
    # habit, so they are left out rather than counted as zero.
    rates = [(income - expenses) / income for income, expenses in found if income > Decimal("100")]

    return {
        "months": len(found),
        "balance": balance,
        "accounts_with_balance": accounts_with,
        "accounts_without_balance": accounts_without,
        "monthly_expenses": monthly_expenses,
        "months_of_buffer": (
            float(balance / monthly_expenses)
            if balance is not None and monthly_expenses > ZERO
            else None
        ),
        "savings_rate": float(_median_float(rates)) if rates else None,
    }


def _liquid_balance(db: Session) -> tuple[Decimal | None, int, int]:
    """Everything the app can actually see, and how much it cannot.

    An account with no balance is reported separately rather than counted as zero: a
    buffer that silently leaves out an account is worse than one that says it did.
    """
    from app.services.balances import current_balance

    total = ZERO
    with_balance = 0
    without = 0
    for account in db.scalars(select(Account)):
        balance, _ = current_balance(db, account.id)
        if balance is None:
            without += 1
        else:
            total += balance
            with_balance += 1
    return (total if with_balance else None), with_balance, without


def _median_float(values: list[Decimal]) -> Decimal:
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[middle]
    return (ordered[middle - 1] + ordered[middle]) / 2


def _empty_position(
    *, balance: Decimal | None = None, accounts_with: int = 0, accounts_without: int = 0
) -> dict:
    return {
        "months": 0,
        "balance": balance,
        "accounts_with_balance": accounts_with,
        "accounts_without_balance": accounts_without,
        "monthly_expenses": None,
        "months_of_buffer": None,
        "savings_rate": None,
    }


def fixed_and_variable(db: Session, date_from: dt.date, date_to: dt.date) -> dict:
    """Spending split into what recurs and what does not, per month.

    "Fixed" means: this transaction belongs to a detected recurring series - matched the
    way ``recurring.transactions_for`` matches, on the series' own group key and amount
    range, so the split can never disagree with what the Terugkerend page shows.

    Worth knowing what this can and cannot say. It is a *lower bound* on fixed costs:
    a standing charge the detector has not recognised counts as variable. That is the
    honest direction to be wrong in - it never claims you are more locked in than you
    are - and confirming series makes it sharper, which is why the counts come along.
    """
    from app.services.recurring import group_key

    by_key: dict[str, list[RecurringSeries]] = {}
    all_series = list(
        db.scalars(select(RecurringSeries).where(RecurringSeries.is_dismissed.is_(False)))
    )
    for row in all_series:
        if row.match_key:
            by_key.setdefault(row.match_key, []).append(row)

    query = _base_filters(
        select(Transaction),
        include_internal=False,
        account_ids=None,
        budget_accounts_only=True,
        exclude_savings=True,
    ).where(
        Transaction.booking_date.between(date_from, date_to),
        Transaction.amount < 0,
    )

    buckets: dict[tuple[int, int], list[Decimal]] = {}
    for row in db.scalars(query):
        amount = money(-row.amount)
        candidates = by_key.get(group_key(row) or "", [])
        # A confirmed series counts by counterparty, whatever the amount. Confirming is
        # you saying "this is a fixed charge of mine"; second-guessing that on a euro
        # figure means a dynamic energy contract or a month of extra phone usage falls
        # out of its own series the moment the bill moves. Unconfirmed series are still
        # matched on the amount range, because there the range is all the evidence there
        # is that these payments belong together.
        matches = [
            candidate
            for candidate in candidates
            if candidate.is_confirmed
            or candidate.min_amount <= abs(row.amount) <= candidate.max_amount
        ]
        bucket = buckets.setdefault((row.booking_date.year, row.booking_date.month), [ZERO, ZERO])
        bucket[0 if matches else 1] += amount

    months = [
        {"year": year, "month": month, "fixed": values[0], "variable": values[1]}
        for (year, month), values in sorted(buckets.items())
    ]
    # Whole months only for the medians: a month still filling up would drag both down
    # and make the fixed share look smaller than it is.
    complete = months[:-1] if _cutoff_day(db, months[-1]["year"], months[-1]["month"]) else months
    median_fixed = _median([row["fixed"] for row in complete]) if complete else ZERO
    median_variable = _median([row["variable"] for row in complete]) if complete else ZERO
    total = median_fixed + median_variable

    return {
        "months": months,
        "median_fixed": median_fixed,
        "median_variable": median_variable,
        "fixed_share": float(median_fixed / total) if total > ZERO else None,
        "series": {
            "total": len(all_series),
            "confirmed": sum(1 for row in all_series if row.is_confirmed),
        },
    }


def _cutoff_day(db: Session, year: int, month: int) -> int | None:
    """The day this month's data stops on, or ``None`` when the month is complete.

    A month is "complete" once the newest transaction in the database is past it; the
    import runs behind, so the calendar date says nothing about how much of a month is
    actually in here.
    """
    newest = db.scalar(select(func.max(Transaction.booking_date)))
    if newest is None or (newest.year, newest.month) != (year, month):
        return None
    days = calendar.monthrange(year, month)[1]
    return None if newest.day >= days else newest.day


def _totals_by_month(
    db: Session, months: list[tuple[int, int]], *, cutoff_day: int | None
) -> dict[tuple[int, int], tuple[Decimal, Decimal]]:
    """Income and expenses per month, each cut off at the same day of the month.

    One query rather than one per month. ``cutoff_day`` is what makes the comparison
    fair: measuring a half-finished month against whole ones is the bug this exists to
    fix.
    """
    if not months:
        return {}
    year_col = func.extract("year", Transaction.booking_date).label("year")
    month_col = func.extract("month", Transaction.booking_date).label("month")
    query = select(
        year_col,
        month_col,
        func.sum(func.greatest(Transaction.amount, 0)).label("income"),
        func.sum(func.least(Transaction.amount, 0)).label("expense"),
    )
    query = _base_filters(
        query,
        include_internal=False,
        account_ids=None,
        budget_accounts_only=True,
        exclude_savings=True,
    )
    spans = [
        (dt.date(y, m, 1), dt.date(y, m, min(cutoff_day or 31, calendar.monthrange(y, m)[1])))
        for y, m in months
    ]
    query = query.where(
        or_(*[Transaction.booking_date.between(start, end) for start, end in spans])
    ).group_by(year_col, month_col)

    return {
        (int(row.year), int(row.month)): (money(row.income), money(-money(row.expense)))
        for row in db.execute(query)
    }


TYPICAL_MONTHS = 6
# Below this the median says more about the gaps in the data than about a habit.
TYPICAL_MINIMUM = 3


def _typical(db: Session, year: int, month: int, *, cutoff_day: int | None) -> dict | None:
    """What a normal month looks like at this point in the month.

    The median of the preceding months rather than simply the month before, because a
    single month is a poor yardstick - one holiday or one tax bill and every figure on
    the dashboard is measured against an outlier. Returns ``None`` when there is not
    enough history to say anything, so the UI can leave the comparison off instead of
    inventing one.
    """
    months = [_shift_month(year, month, -offset) for offset in range(1, TYPICAL_MONTHS + 1)]
    totals = _totals_by_month(db, months, cutoff_day=cutoff_day)
    found = [totals[key] for key in months if key in totals]
    if len(found) < TYPICAL_MINIMUM:
        return None
    return {
        "months": len(found),
        "income": _median([income for income, _ in found]),
        "expenses": _median([expenses for _, expenses in found]),
        "net": _median([income - expenses for income, expenses in found]),
    }


def _projection(
    db: Session,
    year: int,
    month: int,
    *,
    cutoff_day: int | None,
    income: Decimal,
    expenses: Decimal,
) -> dict | None:
    """Where this month lands if the rest of it goes like the rest of other months.

    The obvious approach - what has been spent plus the recurring charges still to come -
    was measured against eleven real months and came out **40% too low every single
    time**, because recurring series are the fixed costs and most spending is not fixed.
    Groceries, fuel and restaurants simply do not appear in them.

    So the remainder is measured instead of modelled: the median of what the *same
    stretch of days* cost in previous months. Same eleven months, same day 14 cut-off:
    8% average error, and the misses fall on both sides rather than all one way.

    ``None`` for a month that is already complete - there is nothing left to project.
    """
    if cutoff_day is None:
        return None
    months = [_shift_month(year, month, -offset) for offset in range(1, TYPICAL_MONTHS + 1)]
    whole = _totals_by_month(db, months, cutoff_day=None)
    partial = _totals_by_month(db, months, cutoff_day=cutoff_day)

    remainders = [
        (whole[key][0] - partial[key][0], whole[key][1] - partial[key][1])
        for key in months
        if key in whole and key in partial
    ]
    if len(remainders) < TYPICAL_MINIMUM:
        return None

    income_left = _median([value for value, _ in remainders])
    expenses_left = _median([value for _, value in remainders])
    projected_income = income + income_left
    projected_expenses = expenses + expenses_left
    return {
        "months": len(remainders),
        "income": projected_income,
        "expenses": projected_expenses,
        "net": projected_income - projected_expenses,
    }


def _median(values: list[Decimal]) -> Decimal:
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[middle]
    return money((ordered[middle - 1] + ordered[middle]) / 2)


def dashboard(db: Session, year: int | None = None, month: int | None = None) -> dict:
    today = dt.date.today()
    available = month_range(db)

    if year is None or month is None:
        # Default to the newest month that actually holds transactions. Importing runs
        # a month behind, so the running calendar month is usually empty and showing
        # it says nothing.
        if available is not None:
            year, month = available[1]
        else:
            year, month = today.year, today.month

    first = dt.date(year, month, 1)
    last = dt.date(year, month, calendar.monthrange(year, month)[1])

    # A month still being filled must only ever be measured against the same stretch of
    # other months. Comparing 14 days against 31 read as "62% less spent" while the
    # honest like-for-like figure was 95% *more* - the tile pointed the wrong way.
    cutoff_day = _cutoff_day(db, year, month)
    if cutoff_day is not None:
        last = dt.date(year, month, cutoff_day)

    breakdown = category_breakdown(db, first, last)
    expenses = sum((row["expense"] for row in breakdown), ZERO)
    income = sum((row["income"] for row in breakdown), ZERO)
    budget = _month_budget(db, year, month)

    # Still exposed for the month-to-month reading, but cut at the same day so it is a
    # like-for-like figure rather than a whole month against a partial one.
    previous_year, previous_month = _shift_month(year, month, -1)
    previous_totals = _totals_by_month(db, [(previous_year, previous_month)], cutoff_day=cutoff_day)
    previous_income, previous_expenses = previous_totals.get(
        (previous_year, previous_month), (ZERO, ZERO)
    )

    inbox = db.scalar(
        select(func.count(Transaction.id)).where(
            Transaction.category_id.is_(None), Transaction.is_internal_transfer.is_(False)
        )
    )

    double_counted = db.scalar(
        select(func.count(Transaction.id)).where(*double_counted_transfers())
    )

    days_in_month = calendar.monthrange(year, month)[1]
    return {
        "year": year,
        "month": month,
        # How much of the month is actually in here, so the page can say so instead of
        # leaving every figure looking mysteriously low.
        "period": {
            "day": cutoff_day or days_in_month,
            "days_in_month": days_in_month,
            "is_partial": cutoff_day is not None,
        },
        "typical": _typical(db, year, month, cutoff_day=cutoff_day),
        # Where the month lands if the rest of it goes like the rest of other months.
        "projection": _projection(
            db, year, month, cutoff_day=cutoff_day, income=income, expenses=expenses
        ),
        "available": (
            {
                "first": f"{available[0][0]}-{available[0][1]:02d}",
                "last": f"{available[1][0]}-{available[1][1]:02d}",
            }
            if available
            else None
        ),
        "double_counted_transfers": double_counted or 0,
        "income": money(income),
        "expenses": money(expenses),
        "net": money(income - expenses),
        "budget": budget,
        "budget_remaining": money(budget - expenses),
        "previous": {
            "year": previous_year,
            "month": previous_month,
            "income": money(previous_income),
            "expenses": money(previous_expenses),
            "net": money(previous_income - previous_expenses),
        },
        "uncategorised_count": inbox or 0,
        # Side-nav counts next to Terugkerend and Regels, like the inbox count above.
        "recurring_to_review": _recurring_to_review(db),
        "pending_rule_suggestions": db.scalar(
            select(func.count(RuleSuggestion.id)).where(
                RuleSuggestion.status == SuggestionStatus.pending
            )
        )
        or 0,
        # Every spending category, not the top eight: the ring's centre says what was
        # spent and has to match the "Uitgaven" tile. The page folds the tail itself.
        "top_categories": [row for row in breakdown if row["kind"] != "income"],
        "budget_progress": _budget_progress(db, year, month, breakdown),
        "upcoming": _upcoming(db),
        "recent": _recent(db, first, last),
    }


def available_years(db: Session) -> list[int]:
    """The years a year picker should offer, newest first.

    Hardcoding "this year and four back" quietly breaks twice: it drops history once
    you have more than five years of it, and it offers years you have no data for. So
    the list comes from the transactions themselves.

    Two adjustments on top of that. The current year is always included, so a fresh
    install has something to select before the first import. And the range is filled
    in rather than listed, because a year without a single transaction is still a year
    you may want to budget for - skipping it would leave a hole in the dropdown.
    """
    first, last = db.execute(
        select(func.min(Transaction.booking_date), func.max(Transaction.booking_date))
    ).one()

    today = dt.date.today().year
    earliest = min(first.year, today) if first else today
    latest = max(last.year, today) if last else today
    return list(range(latest, earliest - 1, -1))


def _shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
    index = (year * 12 + (month - 1)) + delta
    return index // 12, index % 12 + 1
