from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Account, Transaction, User
from app.schemas import AccountOut, AccountUpdate
from app.security import current_user
from app.services.balances import current_balance

router = APIRouter(prefix="/api/accounts", tags=["accounts"], dependencies=[Depends(current_user)])


@router.get("", response_model=list[AccountOut])
def list_accounts(db: Session = Depends(get_db)):
    """Accounts with how much history each one holds.

    The counts make the effect of "meetellen in budget" visible: switching it off on a
    busy account quietly removes those transactions from every report.
    """
    stats = {
        row.account_id: row
        for row in db.execute(
            select(
                Transaction.account_id,
                func.count(Transaction.id).label("count"),
                func.min(Transaction.booking_date).label("first_seen"),
                func.max(Transaction.booking_date).label("last_seen"),
                func.bool_or(Transaction.balance_before.is_not(None)).label("reports_balance"),
            ).group_by(Transaction.account_id)
        )
    }
    accounts = db.scalars(select(Account).order_by(Account.bank, Account.sort_order, Account.iban))

    result = []
    for account in accounts:
        item = AccountOut.model_validate(account)
        row = stats.get(account.id)
        if row is not None:
            item.transaction_count = row.count
            item.first_seen = row.first_seen
            item.last_seen = row.last_seen
            item.current_balance, item.balance_as_of = current_balance(db, account.id)
            # Only ASN reports a balance itself; anything else that still has one is
            # counted up from the opening balance, which is worth saying out loud.
            item.balance_is_derived = item.current_balance is not None and not row.reports_balance
        result.append(item)
    return result


@router.patch("/{account_id}", response_model=AccountOut)
def update_account(
    account_id: int,
    payload: AccountUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(current_user),
):
    account = db.get(Account, account_id)
    if account is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Rekening niet gevonden")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(account, key, value)
    db.commit()
    return account
