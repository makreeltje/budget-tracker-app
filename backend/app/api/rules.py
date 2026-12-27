from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (
    Account,
    Category,
    CategoryRule,
    CategorySource,
    RuleSuggestion,
    SuggestionStatus,
    Transaction,
)
from app.schemas import (
    DeriveRequest,
    PreviousCategory,
    RuleIn,
    RuleOut,
    RuleStats,
    RuleTestResult,
    RuleUpdate,
    SuggestionAccept,
    SuggestionAcceptResult,
    SuggestionOut,
    TransactionOut,
)
from app.security import current_user
from app.services.categorization import (
    RuleEngine,
    apply_rule_to_existing,
    derive_suggestions,
    find_overlapping_active_rule_ids,
    find_overlapping_rules,
)

router = APIRouter(prefix="/api/rules", tags=["rules"], dependencies=[Depends(current_user)])


def _out(db: Session, rule: CategoryRule) -> RuleOut:
    item = RuleOut.model_validate(rule)
    category = db.get(Category, rule.category_id)
    item.category_name = category.name if category else None
    return item


# ---------------------------------------------------------------------- suggestions
# Declared before /{rule_id} so the literal path always wins.
@router.get("/suggestions", response_model=list[SuggestionOut])
def list_suggestions(
    status_filter: SuggestionStatus = Query(SuggestionStatus.pending, alias="status"),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(RuleSuggestion, Category.name)
        .join(Category, Category.id == RuleSuggestion.category_id)
        .where(RuleSuggestion.status == status_filter)
        .order_by(RuleSuggestion.occurrences.desc(), RuleSuggestion.id.desc())
    ).all()
    result = []
    for suggestion, category_name in rows:
        item = SuggestionOut.model_validate(suggestion)
        item.category_name = category_name
        result.append(item)
    return result


@router.post("/suggestions/derive", response_model=list[SuggestionOut])
def derive(payload: DeriveRequest, db: Session = Depends(get_db)):
    """Derive merchant -> category suggestions from already-categorised transactions.

    Run this right after migrating the Sheets history: two years of manual labels are
    enough to bootstrap most of the rule set.
    """
    created = derive_suggestions(
        db, min_occurrences=payload.min_occurrences, min_purity=payload.min_purity
    )
    db.commit()
    return [SuggestionOut.model_validate(item) for item in created]


@router.post("/suggestions/{suggestion_id}/accept", response_model=SuggestionAcceptResult)
def accept_suggestion(suggestion_id: int, payload: SuggestionAccept, db: Session = Depends(get_db)):
    suggestion = db.get(RuleSuggestion, suggestion_id)
    if suggestion is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Voorstel niet gevonden")
    category = db.get(Category, suggestion.category_id)
    if category is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categorie bestaat niet meer")

    rule = CategoryRule(
        name=f"{suggestion.pattern} -> {category.name}",
        category_id=suggestion.category_id,
        match_field=suggestion.match_field,
        match_type=suggestion.match_type,
        pattern=suggestion.pattern,
        priority=payload.priority,
        origin="derived",
    )
    db.add(rule)
    db.flush()
    suggestion.status = SuggestionStatus.accepted
    previous: list[PreviousCategory] = []
    if payload.apply_to_existing:
        result = apply_rule_to_existing(db, rule, only_uncategorised=payload.only_uncategorised)
        previous = [
            PreviousCategory(transaction_id=tx_id, category_id=prev_category_id)
            for tx_id, prev_category_id in result.previous
        ]
    db.commit()
    return SuggestionAcceptResult(rule=_out(db, rule), updated=len(previous), previous=previous)


@router.post("/suggestions/{suggestion_id}/reject", response_model=SuggestionOut)
def reject_suggestion(suggestion_id: int, db: Session = Depends(get_db)):
    suggestion = db.get(RuleSuggestion, suggestion_id)
    if suggestion is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Voorstel niet gevonden")
    suggestion.status = SuggestionStatus.rejected
    db.commit()
    return SuggestionOut.model_validate(suggestion)


@router.post("/suggestions/{suggestion_id}/reconsider", response_model=SuggestionOut)
def reconsider_suggestion(suggestion_id: int, db: Session = Depends(get_db)):
    """Puts a rejected suggestion back under review - the rejected/accepted lists are
    read-only history everywhere else, this is the one way out of them."""
    suggestion = db.get(RuleSuggestion, suggestion_id)
    if suggestion is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Voorstel niet gevonden")
    suggestion.status = SuggestionStatus.pending
    db.commit()
    return SuggestionOut.model_validate(suggestion)


# ---------------------------------------------------------------------------- rules
@router.get("", response_model=list[RuleOut])
def list_rules(db: Session = Depends(get_db)):
    rows = db.scalars(select(CategoryRule).order_by(CategoryRule.priority.desc(), CategoryRule.id))
    return [_out(db, rule) for rule in rows]


# Declared before /{rule_id}, same reason as /suggestions above.
@router.get("/stats", response_model=RuleStats)
def rule_stats(db: Session = Depends(get_db)):
    active_rules = db.scalar(
        select(func.count()).select_from(CategoryRule).where(CategoryRule.is_active.is_(True))
    )
    categorised_total = db.scalar(
        select(func.count()).select_from(Transaction).where(Transaction.category_id.is_not(None))
    )
    rule_categorised = db.scalar(
        select(func.count())
        .select_from(Transaction)
        .where(Transaction.category_source == CategorySource.rule)
    )
    pending_suggestions = db.scalar(
        select(func.count())
        .select_from(RuleSuggestion)
        .where(RuleSuggestion.status == SuggestionStatus.pending)
    )
    return RuleStats(
        active_rules=active_rules or 0,
        rule_categorised=rule_categorised or 0,
        categorised_total=categorised_total or 0,
        pending_suggestions=pending_suggestions or 0,
        overlapping_rule_ids=sorted(find_overlapping_active_rule_ids(db)),
    )


@router.post("", response_model=RuleOut, status_code=status.HTTP_201_CREATED)
def create_rule(
    payload: RuleIn,
    apply_to_existing: bool = Query(True),
    only_uncategorised: bool = Query(True),
    db: Session = Depends(get_db),
):
    if db.get(Category, payload.category_id) is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categorie bestaat niet")
    if payload.account_id is not None and db.get(Account, payload.account_id) is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Rekening bestaat niet")
    rule = CategoryRule(**payload.model_dump())
    db.add(rule)
    db.flush()
    if apply_to_existing:
        apply_rule_to_existing(db, rule, only_uncategorised=only_uncategorised)
    db.commit()
    return _out(db, rule)


@router.post("/preview", response_model=RuleTestResult)
def preview_rule(payload: RuleIn, limit: int = 20, db: Session = Depends(get_db)):
    """Show which transactions a rule would match, before saving it."""
    draft = CategoryRule(**payload.model_dump())
    draft.id = 0
    engine = RuleEngine([draft])
    if engine.invalid:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Ongeldig patroon: {engine.invalid[0][1]}"
        )

    matches = []
    for transaction in db.scalars(select(Transaction)):
        if engine.match(transaction, account_id=transaction.account_id) is not None:
            matches.append(transaction)
    would_recategorise = sum(
        1 for row in matches if row.category_id not in (None, payload.category_id)
    )
    would_fill = sum(1 for row in matches if row.category_id is None)
    conflicting = find_overlapping_rules(db, payload.match_field, payload.pattern)
    return RuleTestResult(
        matches=len(matches),
        sample=[TransactionOut.model_validate(row) for row in matches[:limit]],
        would_recategorise=would_recategorise,
        would_fill=would_fill,
        conflicting_rules=[_out(db, rule) for rule in conflicting],
    )


@router.post("/recategorise")
def recategorise(
    only_uncategorised: bool = Query(True, description="Laat handmatige keuzes met rust"),
    db: Session = Depends(get_db),
):
    """Re-run the full rule set over stored transactions."""
    engine = RuleEngine.load(db)
    query = select(Transaction)
    if only_uncategorised:
        query = query.where(Transaction.category_id.is_(None))
    else:
        # Never silently overwrite a human decision - clicking to accept an AI
        # suggestion counts as one, same as typing a category in by hand.
        query = query.where(
            Transaction.category_source.not_in([CategorySource.manual, CategorySource.ai])
        )

    updated = 0
    for transaction in db.scalars(query):
        matched = engine.match(transaction, account_id=transaction.account_id)
        if matched is not None and transaction.category_id != matched.category_id:
            transaction.category_id = matched.category_id
            transaction.category_source = CategorySource.rule
            transaction.applied_rule_id = matched.id
            updated += 1
    db.commit()
    return {"updated": updated, "invalid_rules": [name.id for name, _ in engine.invalid]}


@router.patch("/{rule_id}", response_model=RuleOut)
def update_rule(rule_id: int, payload: RuleUpdate, db: Session = Depends(get_db)):
    rule = db.get(CategoryRule, rule_id)
    if rule is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Regel niet gevonden")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(rule, key, value)
    db.commit()
    return _out(db, rule)


@router.post("/{rule_id}/apply")
def apply_rule(rule_id: int, only_uncategorised: bool = Query(True), db: Session = Depends(get_db)):
    rule = db.get(CategoryRule, rule_id)
    if rule is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Regel niet gevonden")
    result = apply_rule_to_existing(db, rule, only_uncategorised=only_uncategorised)
    db.commit()
    return {"updated": result.updated}


@router.delete("/{rule_id}")
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.get(CategoryRule, rule_id)
    if rule is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Regel niet gevonden")
    db.delete(rule)
    db.commit()
    return {"deleted": rule_id}
