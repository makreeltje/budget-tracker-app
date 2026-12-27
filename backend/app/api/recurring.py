from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Account, Category, RecurringSeries
from app.schemas import RecurringOut, RecurringUpdate, TransactionOut
from app.security import current_user
from app.services import recurring as recurring_service

router = APIRouter(
    prefix="/api/recurring", tags=["recurring"], dependencies=[Depends(current_user)]
)


def _out(db: Session, row: RecurringSeries) -> RecurringOut:
    item = RecurringOut.model_validate(row)
    if row.category_id:
        category = db.get(Category, row.category_id)
        item.category_name = category.name if category else None
    if row.account_id:
        account = db.get(Account, row.account_id)
        item.account_name = account.name if account else None
        item.bank = account.bank if account else None
    # Computed rather than stored: both depend on today, and a stored value would be
    # wrong the morning after detection ran.
    today = dt.date.today()
    item.expected_on = recurring_service.expected_on_or_after(
        row.next_expected, row.median_interval_days, on=today
    )
    item.is_stopped = row.next_expected is not None and item.expected_on is None
    item.days_silent = (today - row.last_seen).days if row.last_seen else None
    return item


@router.get("", response_model=list[RecurringOut])
def list_series(
    include_dismissed: bool = False,
    min_confidence: float = Query(0.0, ge=0, le=1),
    db: Session = Depends(get_db),
):
    query = select(RecurringSeries).where(RecurringSeries.confidence >= min_confidence)
    if not include_dismissed:
        query = query.where(RecurringSeries.is_dismissed.is_(False))
    rows = db.scalars(
        query.order_by(RecurringSeries.confidence.desc(), RecurringSeries.average_amount.desc())
    )
    return [_out(db, row) for row in rows]


@router.post("/refresh", response_model=list[RecurringOut])
def refresh(
    min_occurrences: int | None = None,
    amount_tolerance: float | None = None,
    db: Session = Depends(get_db),
):
    """Re-scan the history for periodic transactions (subscriptions, fixed charges)."""
    kwargs = {}
    if min_occurrences is not None:
        kwargs["min_occurrences"] = min_occurrences
    if amount_tolerance is not None:
        kwargs["amount_tolerance"] = amount_tolerance
    rows = recurring_service.refresh(db, **kwargs)
    db.commit()
    return [_out(db, row) for row in rows]


@router.patch("/{series_id}", response_model=RecurringOut)
def update_series(series_id: int, payload: RecurringUpdate, db: Session = Depends(get_db)):
    series = db.get(RecurringSeries, series_id)
    if series is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reeks niet gevonden")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(series, key, value)
    db.commit()
    return _out(db, series)


@router.get("/{series_id}/transactions", response_model=list[TransactionOut])
def series_transactions(series_id: int, db: Session = Depends(get_db)):
    series = db.get(RecurringSeries, series_id)
    if series is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reeks niet gevonden")

    accounts = {row.id: row for row in db.scalars(select(Account))}
    result = []
    for row in recurring_service.transactions_for(db, series):
        item = TransactionOut.model_validate(row)
        account = accounts.get(row.account_id)
        if account is not None:
            item.account_iban = account.iban
            item.account_name = account.name
            item.bank = account.bank
        result.append(item)
    return result
