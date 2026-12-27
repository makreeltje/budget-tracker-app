from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Budget, Category, CategoryRule, Transaction
from app.schemas import CategoryIn, CategoryOut, CategoryUpdate
from app.security import current_user
from app.services.colors import effective_colors

router = APIRouter(
    prefix="/api/categories", tags=["categories"], dependencies=[Depends(current_user)]
)


def _count_by_category(db: Session, column) -> dict[int, int]:
    return dict(db.execute(select(column, func.count()).group_by(column)).all())


def _with_counts(db: Session, categories: list[Category]) -> list[CategoryOut]:
    counts = _count_by_category(db, Transaction.category_id)
    rules = _count_by_category(db, CategoryRule.category_id)
    budgets = _count_by_category(db, Budget.category_id)
    # Colours are resolved against every category, archived ones included, so the
    # automatic ones stay distinct and stable.
    colors = effective_colors(list(db.scalars(select(Category))))
    result = []
    for category in categories:
        item = CategoryOut.model_validate(category)
        item.transaction_count = counts.get(category.id, 0)
        item.rule_count = rules.get(category.id, 0)
        item.budget_count = budgets.get(category.id, 0)
        item.effective_color = colors.get(category.id, item.effective_color)
        result.append(item)
    return result


def _single(db: Session, category: Category) -> CategoryOut:
    item = CategoryOut.model_validate(category)
    colors = effective_colors(list(db.scalars(select(Category))))
    item.effective_color = colors.get(category.id, item.effective_color)
    return item


@router.get("", response_model=list[CategoryOut])
def list_categories(include_archived: bool = False, db: Session = Depends(get_db)):
    query = select(Category).order_by(Category.sort_order, Category.name)
    if not include_archived:
        query = query.where(Category.is_archived.is_(False))
    return _with_counts(db, list(db.scalars(query)))


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryIn, db: Session = Depends(get_db)):
    existing = db.scalar(select(Category).where(Category.name.ilike(payload.name.strip())))
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Categorie bestaat al")
    category = Category(**payload.model_dump())
    category.name = category.name.strip()
    db.add(category)
    db.commit()
    return _single(db, category)


@router.patch("/{category_id}", response_model=CategoryOut)
def update_category(category_id: int, payload: CategoryUpdate, db: Session = Depends(get_db)):
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categorie niet gevonden")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"]:
        clash = db.scalar(
            select(Category).where(
                Category.name.ilike(data["name"].strip()), Category.id != category_id
            )
        )
        if clash is not None:
            raise HTTPException(
                status.HTTP_409_CONFLICT, "Er bestaat al een categorie met die naam"
            )
        data["name"] = data["name"].strip()
    for key, value in data.items():
        setattr(category, key, value)
    db.commit()
    return _single(db, category)


@router.delete("/{category_id}")
def delete_category(
    category_id: int,
    reassign_to: int | None = Query(
        None, description="Verplaats bestaande transacties naar deze categorie"
    ),
    db: Session = Depends(get_db),
):
    """Delete a category. Transactions are moved to ``reassign_to`` or to the inbox.

    Archiving (PATCH is_archived) is usually preferable: it keeps the history intact.
    """
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categorie niet gevonden")
    if reassign_to is not None and db.get(Category, reassign_to) is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Doelcategorie bestaat niet")

    affected = db.query(Transaction).filter(Transaction.category_id == category_id)
    moved = affected.update({Transaction.category_id: reassign_to}, synchronize_session=False)
    db.delete(category)
    db.commit()
    return {"deleted": category_id, "transactions_moved": moved, "moved_to": reassign_to}
