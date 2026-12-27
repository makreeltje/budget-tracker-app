from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Budget, Category
from app.schemas import BudgetBulkIn, BudgetCopyIn, BudgetIn, BudgetOut
from app.security import current_user

router = APIRouter(prefix="/api/budgets", tags=["budgets"], dependencies=[Depends(current_user)])


@router.get("", response_model=list[BudgetOut])
def list_budgets(year: int, db: Session = Depends(get_db)):
    return list(
        db.scalars(
            select(Budget).where(Budget.year == year).order_by(Budget.category_id, Budget.month)
        )
    )


def _upsert(db: Session, item: BudgetIn) -> Budget:
    if db.get(Category, item.category_id) is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Categorie {item.category_id} bestaat niet"
        )
    budget = db.scalar(
        select(Budget).where(
            Budget.category_id == item.category_id,
            Budget.year == item.year,
            Budget.month == item.month,
        )
    )
    if budget is None:
        budget = Budget(**item.model_dump())
        db.add(budget)
    else:
        budget.amount = item.amount
        budget.note = item.note
    return budget


@router.put("", response_model=BudgetOut)
def set_budget(payload: BudgetIn, db: Session = Depends(get_db)):
    budget = _upsert(db, payload)
    db.commit()
    return budget


@router.put("/bulk", response_model=list[BudgetOut])
def set_budgets(payload: BudgetBulkIn, db: Session = Depends(get_db)):
    budgets = [_upsert(db, item) for item in payload.items]
    db.commit()
    return budgets


@router.post("/copy-year", response_model=list[BudgetOut])
def copy_year(payload: BudgetCopyIn, db: Session = Depends(get_db)):
    """Copy a full year of budgets, e.g. to start next year from this year's numbers."""
    source = list(db.scalars(select(Budget).where(Budget.year == payload.from_year)))
    if not source:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Geen budgetten voor {payload.from_year}")
    existing = {
        (row.category_id, row.month): row
        for row in db.scalars(select(Budget).where(Budget.year == payload.to_year))
    }
    written = []
    for row in source:
        target = existing.get((row.category_id, row.month))
        if target is None:
            target = Budget(
                category_id=row.category_id,
                year=payload.to_year,
                month=row.month,
                amount=row.amount,
                note=row.note,
            )
            db.add(target)
        elif payload.overwrite:
            target.amount = row.amount
            target.note = row.note
        else:
            continue
        written.append(target)
    db.commit()
    return written


@router.delete("/cell")
def clear_budget(category_id: int, year: int, month: int, db: Session = Depends(get_db)):
    """Remove the budget for one category-month, so the cell is empty again.

    Empty is not the same as zero: zero means "should not be spent" and counts as
    over budget the moment anything is, while empty means no budget was set.
    """
    budget = db.scalar(
        select(Budget).where(
            Budget.category_id == category_id, Budget.year == year, Budget.month == month
        )
    )
    if budget is None:
        return {"deleted": None}
    db.delete(budget)
    db.commit()
    return {"deleted": budget.id}


@router.delete("/{budget_id}")
def delete_budget(budget_id: int, db: Session = Depends(get_db)):
    budget = db.get(Budget, budget_id)
    if budget is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Budget niet gevonden")
    db.delete(budget)
    db.commit()
    return {"deleted": budget_id}
