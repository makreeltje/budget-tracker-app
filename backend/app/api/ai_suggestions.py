from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import (
    AiSuggestion,
    AppState,
    Category,
    CategorySource,
    SuggestionStatus,
    Transaction,
    utcnow,
)
from app.schemas import (
    AiAcceptAllResult,
    AiGenerateRequest,
    AiGenerateResult,
    AiSettingsOut,
    AiSettingsUpdate,
    AiStatusOut,
    AiSuggestionOut,
)
from app.security import current_user
from app.services.ai_categorization import (
    effective_batch_size,
    effective_confidence_threshold,
    effective_excluded_categories_raw,
    effective_model,
    generate_suggestions,
    generations_last_30_days,
    is_configured,
    still_open,
    uncategorised_without_a_pending_suggestion,
)

_SETTINGS_KEYS = {
    "batch_size": "ai_batch_size",
    "excluded_categories": "ai_excluded_categories",
    "model": "ai_model",
    "confidence_threshold": "ai_confidence_threshold",
}

router = APIRouter(
    prefix="/api/ai-suggestions", tags=["ai-suggestions"], dependencies=[Depends(current_user)]
)


def _out(suggestion: AiSuggestion, category_name: str | None) -> AiSuggestionOut:
    item = AiSuggestionOut.model_validate(suggestion)
    item.category_name = category_name
    return item


@router.get("/status", response_model=AiStatusOut)
def status_(db: Session = Depends(get_db)):
    """Whether the feature is switched on, and how much work is waiting for it -
    lets the button on the transaction list show itself only when there is something
    to do."""
    pending_count = db.scalar(select(func.count()).select_from(AiSuggestion).where(still_open()))
    return AiStatusOut(
        configured=is_configured(),
        model=effective_model(db),
        batch_size=effective_batch_size(db),
        pending_count=pending_count or 0,
        uncategorised_count=len(uncategorised_without_a_pending_suggestion(db)),
        generations_last_30_days=generations_last_30_days(db),
    )


def _settings_out(db: Session) -> AiSettingsOut:
    return AiSettingsOut(
        batch_size=effective_batch_size(db),
        excluded_categories=effective_excluded_categories_raw(db),
        model=effective_model(db),
        confidence_threshold=effective_confidence_threshold(db),
        default_batch_size=settings.ai_categorization_batch_size,
        default_excluded_categories=settings.ai_categorization_excluded_categories,
        default_model=settings.gemini_model,
        default_confidence_threshold=settings.ai_categorization_confidence_threshold,
    )


@router.get("/settings", response_model=AiSettingsOut)
def get_settings(db: Session = Depends(get_db)):
    """The four knobs worth tuning without a redeploy. AI_CATEGORIZATION_ENABLED
    and GEMINI_API_KEY stay env-only on purpose - a secret and a feature gate belong
    at deploy time."""
    return _settings_out(db)


@router.patch("/settings", response_model=AiSettingsOut)
def update_settings(payload: AiSettingsUpdate, db: Session = Depends(get_db)):
    """Omit a field to leave it alone. Send it empty (or, for the numeric fields,
    null) to reset just that field back to its env-var default."""
    data = payload.model_dump(exclude_unset=True)
    for field, key in _SETTINGS_KEYS.items():
        if field not in data:
            continue
        value = data[field]
        is_reset = value is None or (isinstance(value, str) and value.strip() == "")
        row = db.get(AppState, key)
        if is_reset:
            if row is not None:
                db.delete(row)
        elif row is None:
            db.add(AppState(key=key, value=str(value)))
        else:
            row.value = str(value)
            row.updated_at = utcnow()
    db.commit()
    return _settings_out(db)


@router.get("", response_model=list[AiSuggestionOut])
def list_suggestions(
    status_filter: SuggestionStatus = Query(SuggestionStatus.pending, alias="status"),
    db: Session = Depends(get_db),
):
    # "Pending" means pending *and still actionable*; see still_open(). The other
    # statuses are plain history, so they are matched as stored.
    condition = (
        still_open()
        if status_filter == SuggestionStatus.pending
        else AiSuggestion.status == status_filter
    )
    rows = db.execute(
        select(AiSuggestion, Category.name)
        .join(Category, Category.id == AiSuggestion.category_id)
        .where(condition)
        .order_by(AiSuggestion.id.desc())
    ).all()
    return [_out(suggestion, category_name) for suggestion, category_name in rows]


@router.post("/generate", response_model=AiGenerateResult)
def generate(payload: AiGenerateRequest, db: Session = Depends(get_db)):
    """Ask the model for suggestions on whatever is still uncategorised. Only ever
    runs when you click the button - see app.services.ai_categorization for the
    full explanation of what leaves the server and when."""
    # Belt and braces next to leaving GEMINI_API_KEY unset on the demo: this endpoint
    # costs real money per call, and a public URL is exactly where you do not want a
    # copied config to start billing the owner.
    if settings.demo_mode:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "AI-suggesties zijn uitgeschakeld in de demo"
        )
    if not is_configured():
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "AI-categorisatie is niet ingeschakeld of geconfigureerd"
        )
    try:
        result = generate_suggestions(
            db, limit=payload.limit, transaction_ids=payload.transaction_ids
        )
    except RuntimeError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
    db.commit()

    category_names = {c.id: c.name for c in db.scalars(select(Category))}
    return AiGenerateResult(
        created=len(result.suggestions),
        suggestions=[_out(s, category_names.get(s.category_id)) for s in result.suggestions],
        failed_batches=result.failed_batches,
    )


@router.post("/accept-all", response_model=AiAcceptAllResult)
def accept_all(db: Session = Depends(get_db)):
    """Accept every open suggestion in one call, instead of one click each.

    Never touches a transaction that already has a category. This is a bulk action on
    a list you have not read one by one, so it must not be able to overwrite a choice
    you made yourself - the whole point of a suggestion is that it fills a gap.
    """
    pending = list(db.scalars(select(AiSuggestion).where(still_open())))
    category_names = {c.id: c.name for c in db.scalars(select(Category))}
    accepted: list[AiSuggestionOut] = []
    for suggestion in pending:
        transaction = db.get(Transaction, suggestion.transaction_id)
        category_name = category_names.get(suggestion.category_id)
        if transaction is None or category_name is None:
            continue
        if transaction.category_id is not None:
            continue  # belt and braces: still_open() already excluded these
        transaction.category_id = suggestion.category_id
        transaction.category_source = CategorySource.ai
        suggestion.status = SuggestionStatus.accepted
        accepted.append(_out(suggestion, category_name))
    db.commit()
    return AiAcceptAllResult(accepted=len(accepted), suggestions=accepted)


@router.post("/{suggestion_id}/accept", response_model=AiSuggestionOut)
def accept_suggestion(suggestion_id: int, db: Session = Depends(get_db)):
    suggestion = db.get(AiSuggestion, suggestion_id)
    if suggestion is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Voorstel niet gevonden")
    transaction = db.get(Transaction, suggestion.transaction_id)
    category = db.get(Category, suggestion.category_id)
    if transaction is None or category is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Transactie of categorie bestaat niet meer"
        )

    transaction.category_id = category.id
    transaction.category_source = CategorySource.ai
    suggestion.status = SuggestionStatus.accepted
    db.commit()
    return _out(suggestion, category.name)


@router.post("/{suggestion_id}/reject", response_model=AiSuggestionOut)
def reject_suggestion(suggestion_id: int, db: Session = Depends(get_db)):
    suggestion = db.get(AiSuggestion, suggestion_id)
    if suggestion is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Voorstel niet gevonden")
    suggestion.status = SuggestionStatus.rejected
    db.commit()
    category = db.get(Category, suggestion.category_id)
    return _out(suggestion, category.name if category else None)
