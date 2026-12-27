"""Account balances, from the bank's own running total or from an opening balance.

ASN supplies a balance per transaction (``Transaction.balance_before``); KNAB's export
has no such field. For those, an ``Account.opening_balance`` you enter yourself closes
the gap: the balance is that figure plus every transaction since.

What this module will not do is sum transactions without an opening balance and call
the result a balance - that is silently wrong for any account whose imported history
does not start at its very first transaction. No opening balance, no number: ``None``.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Iterable, Sequence
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Account, Transaction
from app.services.reports import ZERO, money


def daily_balances(db: Session, account_id: int) -> dict[dt.date, Decimal]:
    """End-of-day balance for every day this account moved, from whichever source it has.

    Two sources, in order of trust:

    1. The bank's own running balance (``balance_before``), which ASN supplies per
       transaction. Self-correcting: each row states the balance independently, so a
       missing period shows up as a gap rather than silently shifting everything after
       it (see ``find_balance_gaps``).
    2. An ``opening_balance`` you entered, plus the transactions added up from there.
       This is what makes KNAB - which reports no balance at all - chartable. It is
       only as good as the history being complete: one missing transaction shifts every
       balance after it, with nothing to detect that. Hence the second choice.

    Empty when the account has neither.
    """
    rows = list(
        db.scalars(
            select(Transaction)
            .where(Transaction.account_id == account_id, Transaction.balance_before.is_not(None))
            .order_by(Transaction.booking_date, Transaction.id)
        )
    )
    if rows:
        # Last transaction of the day wins; rows arrive in booking order.
        return {
            row.booking_date: money(Decimal(row.balance_before) + Decimal(row.amount))
            for row in rows
        }

    account = db.get(Account, account_id)
    if account is None or account.opening_balance is None:
        return {}

    running = Decimal(account.opening_balance)
    daily: dict[dt.date, Decimal] = {}
    for row in db.scalars(
        select(Transaction)
        .where(Transaction.account_id == account_id)
        .order_by(Transaction.booking_date, Transaction.id)
    ):
        running += Decimal(row.amount)
        daily[row.booking_date] = money(running)
    return daily


def current_balance(db: Session, account_id: int) -> tuple[Decimal | None, dt.date | None]:
    """Balance as of the most recent day the account moved, and that day.

    ``(None, None)`` when the account has neither a bank-reported balance nor an
    opening balance to count up from.
    """
    daily = daily_balances(db, account_id)
    if not daily:
        return None, None
    last_date = max(daily)
    return daily[last_date], last_date


def find_balance_gaps(db: Session, account_ids: Iterable[int]) -> list[dict]:
    """Breaks in the balance chain for the given accounts.

    Every transaction that reports a balance carries a fact independent of the
    others: "the account held exactly this much right before this booking." Chained
    in order, ``balance_before + amount`` of one transaction must equal
    ``balance_before`` of the next. When it does not, a transaction is missing
    between them - almost always a period that has not been imported yet, since the
    bank would not otherwise report an inconsistent balance for its own booking.
    """
    gaps: list[dict] = []
    for account_id in {aid for aid in account_ids if aid is not None}:
        account = db.get(Account, account_id)
        if account is None:
            continue
        rows = list(
            db.scalars(
                select(Transaction)
                .where(
                    Transaction.account_id == account_id, Transaction.balance_before.is_not(None)
                )
                .order_by(Transaction.booking_date, Transaction.id)
            )
        )
        for previous, current in zip(rows, rows[1:], strict=False):
            expected = Decimal(previous.balance_before) + Decimal(previous.amount)
            actual = Decimal(current.balance_before)
            if expected != actual:
                gaps.append(
                    {
                        "account_id": account_id,
                        "account_name": account.name,
                        "bank": account.bank,
                        "after_date": previous.booking_date,
                        "before_date": current.booking_date,
                        "expected_balance": money(expected),
                        "actual_balance": money(actual),
                        "difference": money(actual - expected),
                    }
                )
    return gaps


def accounts_with_balance_data(db: Session) -> list[int]:
    """Every account whose balance can be established: the bank reports one, or you
    entered an opening balance to count up from."""
    reported = set(
        db.scalars(
            select(Transaction.account_id).where(Transaction.balance_before.is_not(None)).distinct()
        )
    )
    opened = set(db.scalars(select(Account.id).where(Account.opening_balance.is_not(None))))
    return sorted(reported | opened)


def balance_history(db: Session, account_ids: Sequence[int]) -> dict:
    """Daily end-of-day balance per account, plus the combined total across them.

    Each account's series only starts on the day its own history starts - nothing is
    invented before that. From there it is forward-filled onto one shared date axis
    (a day with no transaction repeats the last known balance) so several accounts
    can be drawn on, and summed into, one chart. The total on any given date only
    counts accounts whose history has started by then, so a newer account does not
    make the total look like it dropped the moment it is added.
    """
    accounts = {
        row.id: row for row in db.scalars(select(Account).where(Account.id.in_(account_ids)))
    }
    ordered_ids = [account_id for account_id in account_ids if account_id in accounts]

    daily_by_account: dict[int, dict[dt.date, Decimal]] = {}
    for account_id in ordered_ids:
        daily = daily_balances(db, account_id)
        if daily:  # an account with no way to establish a balance has no series
            daily_by_account[account_id] = daily
    ordered_ids = [account_id for account_id in ordered_ids if account_id in daily_by_account]

    all_dates = sorted({date for daily in daily_by_account.values() for date in daily})
    running: dict[int, Decimal | None] = dict.fromkeys(ordered_ids)
    per_account_points: dict[int, list[dict]] = {account_id: [] for account_id in ordered_ids}
    total_points: list[dict] = []

    for date in all_dates:
        for account_id in ordered_ids:
            if date in daily_by_account[account_id]:
                running[account_id] = daily_by_account[account_id][date]
            if running[account_id] is not None:
                per_account_points[account_id].append(
                    {"date": date, "balance": running[account_id]}
                )
        known = [balance for balance in running.values() if balance is not None]
        total_points.append({"date": date, "balance": money(sum(known, ZERO))})

    # An account that was emptied and closed would otherwise be forward-filled at zero
    # all the way to today, riding along the bottom of the chart forever. Its series
    # stops at the last day it actually held anything. Only the *tail* is trimmed, so an
    # account that hit zero and was used again later keeps that stretch.
    for points in per_account_points.values():
        while points and points[-1]["balance"] == ZERO:
            points.pop()

    return {
        "accounts": [
            {
                "account_id": account_id,
                "account_name": accounts[account_id].name,
                "bank": accounts[account_id].bank,
                "points": per_account_points[account_id],
            }
            for account_id in ordered_ids
        ],
        "total": total_points,
    }
