from __future__ import annotations

import calendar
import datetime as dt
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api._json import ExactJSONResponse
from app.db import get_db
from app.security import current_user
from app.services import balances as balances_service
from app.services import reports as reports_service

router = APIRouter(prefix="/api/reports", tags=["reports"], dependencies=[Depends(current_user)])


@router.get("/dashboard")
def dashboard(year: int | None = None, month: int | None = None, db: Session = Depends(get_db)):
    return ExactJSONResponse(reports_service.dashboard(db, year=year, month=month))


@router.get("/fixed-variable")
def fixed_variable(
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    db: Session = Depends(get_db),
):
    start, end = _default_period(date_from, date_to)
    return ExactJSONResponse(reports_service.fixed_and_variable(db, start, end))


@router.get("/position")
def position(db: Session = Depends(get_db)):
    """Buffer and savings rate. Deliberately not part of /dashboard: neither figure
    changes when you page through months, so it would be recomputed for nothing."""
    return ExactJSONResponse(reports_service.financial_position(db))


@router.get("/years")
def years(db: Session = Depends(get_db)) -> list[int]:
    return reports_service.available_years(db)


@router.get("/budget-overview")
def budget_overview(
    year: int = Query(default_factory=lambda: dt.date.today().year),
    include_internal: bool = False,
    account_ids: list[int] | None = Query(None),
    include_archived: bool = False,
    db: Session = Depends(get_db),
):
    """Budgeted vs. actual per category per month - the 'Overzicht Financien' view."""
    return ExactJSONResponse(
        reports_service.budget_overview(
            db,
            year,
            include_internal=include_internal,
            account_ids=account_ids,
            include_archived=include_archived,
        )
    )


@router.get("/categories")
def categories(
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    include_internal: bool = False,
    account_ids: list[int] | None = Query(None),
    db: Session = Depends(get_db),
):
    date_from, date_to = _default_period(date_from, date_to)
    return ExactJSONResponse(
        reports_service.category_breakdown(
            db, date_from, date_to, include_internal=include_internal, account_ids=account_ids
        )
    )


@router.get("/trend")
def trend(
    months: int = Query(24, ge=1, le=120),
    include_internal: bool = False,
    account_ids: list[int] | None = Query(None),
    end_year: int | None = Query(None, ge=2000, le=2100),
    end_month: int | None = Query(None, ge=1, le=12),
    db: Session = Depends(get_db),
):
    return ExactJSONResponse(
        reports_service.monthly_trend(
            db,
            months,
            include_internal=include_internal,
            account_ids=account_ids,
            end=(end_year, end_month) if end_year and end_month else None,
        )
    )


@router.get("/balance-history")
def balance_history(account_ids: list[int] | None = Query(None), db: Session = Depends(get_db)):
    """Daily balance per account and combined, for whichever accounts have a balance
    (the bank reports one, or you entered an opening balance). Defaults to every
    account that has balance data when none is specified."""
    ids = account_ids or balances_service.accounts_with_balance_data(db)
    return ExactJSONResponse(balances_service.balance_history(db, ids))


@router.get("/accounts")
def accounts(
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    include_internal: bool = False,
    db: Session = Depends(get_db),
):
    """Income/expense/net are a cashflow total for the period, excluding internal
    transfers by default - not the same thing as what is actually in the account.
    current_balance is that actual figure (only ASN reports one; None for KNAB), so
    a big "net" swing from funding transfers between your own accounts does not get
    mistaken for the real balance."""
    date_from, date_to = _default_period(date_from, date_to)
    result = reports_service.account_comparison(
        db, date_from, date_to, include_internal=include_internal
    )
    for entry in result["accounts"]:
        balance, as_of = balances_service.current_balance(db, entry["account_id"])
        entry["current_balance"] = str(balance) if balance is not None else None
        entry["balance_as_of"] = as_of.isoformat() if as_of else None
    for bank in result["banks"]:
        balances = [
            a["current_balance"]
            for a in result["accounts"]
            if a["bank"] == bank["bank"] and a["current_balance"] is not None
        ]
        bank["current_balance"] = str(sum(Decimal(b) for b in balances)) if balances else None
    return ExactJSONResponse(result)


def _default_period(date_from: dt.date | None, date_to: dt.date | None) -> tuple[dt.date, dt.date]:
    today = dt.date.today()
    if date_from is None:
        date_from = today.replace(month=1, day=1)
    if date_to is None:
        date_to = dt.date(today.year, today.month, calendar.monthrange(today.year, today.month)[1])
    return date_from, date_to
