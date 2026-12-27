"""AI-assisted categorisation: ask an LLM for a category on transactions no rule
already matched.

Off by default, and nothing here runs on its own. Generation only happens when
explicitly requested (the "AI-suggesties genereren" action), never on a schedule and
never after an import. A result is a row in :class:`AiSuggestion` - a proposal shown
as a badge you click to accept, exactly like a rule suggestion. Nothing about a
transaction changes until you do.

Transaction descriptions, counterparty names and amounts leave the server as part of
the prompt. No account numbers, no IBANs, no user identity - but this is still data
leaving your own infrastructure, which is why the feature needs an explicit opt-in
(``AI_CATEGORIZATION_ENABLED``) on top of a configured API key.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
import time
from collections import Counter, defaultdict
from typing import Any, NamedTuple, Protocol

from google.genai.errors import APIError
from pydantic import BaseModel, Field
from sqlalchemy import ColumnElement, and_, func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import AiSuggestion, AppState, Category, SuggestionStatus, Transaction
from app.parsers.normalize import merchant_group_key

logger = logging.getLogger("budget-tracker.ai")

# 429 (rate limited) and the 5xx family are transient - Gemini's own wording for a 503
# is literally "usually temporary, try again later". A bad request, an invalid key or
# an unknown model (400/401/403/404) will not fix itself by retrying.
_RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504, 529}

# Runtime-adjustable via /api/ai-suggestions/settings, stored as AppState rows so
# changing them needs no redeploy. Deliberately just these three: AI_CATEGORIZATION_
# ENABLED and GEMINI_API_KEY stay env-only - a secret and a feature gate belong at
# deploy time, not behind a settings form.
_KEY_BATCH_SIZE = "ai_batch_size"
_KEY_MODEL = "ai_model"
_KEY_EXCLUDED_CATEGORIES = "ai_excluded_categories"
_KEY_CONFIDENCE_THRESHOLD = "ai_confidence_threshold"


def is_configured() -> bool:
    return bool(settings.ai_categorization_enabled and settings.gemini_api_key)


def effective_batch_size(db: Session) -> int:
    row = db.get(AppState, _KEY_BATCH_SIZE)
    if row and row.value.strip():
        try:
            value = int(row.value)
        except ValueError:
            value = 0
        if value > 0:
            return value
    return settings.ai_categorization_batch_size


def effective_model(db: Session) -> str:
    row = db.get(AppState, _KEY_MODEL)
    if row and row.value.strip():
        return row.value.strip()
    return settings.gemini_model


def effective_excluded_categories_raw(db: Session) -> str:
    """The comma-separated string as configured - for round-tripping through the
    settings form without losing the exact text someone typed."""
    row = db.get(AppState, _KEY_EXCLUDED_CATEGORIES)
    if row and row.value.strip():
        return row.value
    return settings.ai_categorization_excluded_categories


def effective_excluded_categories(db: Session) -> set[str]:
    raw = effective_excluded_categories_raw(db)
    return {name.strip().lower() for name in raw.split(",") if name.strip()}


def effective_confidence_threshold(db: Session) -> float:
    row = db.get(AppState, _KEY_CONFIDENCE_THRESHOLD)
    if row and row.value.strip():
        try:
            value = float(row.value)
        except ValueError:
            value = -1.0
        if 0.0 <= value <= 1.0:
            return value
    return settings.ai_categorization_confidence_threshold


class _Verdict(BaseModel):
    """One row of the model's structured response."""

    transaction_id: int
    category: str  # must match an existing category name, or "GEEN"
    reasoning: str = Field(max_length=200, default="")
    # The model's own estimate of how sure it is, 0 (guessing) to 1 (certain). Not
    # validated against the actual outcome - it is a self-report, treat it as a
    # useful signal rather than a guarantee.
    confidence: float = Field(ge=0.0, le=1.0, default=1.0)


class _Response(BaseModel):
    verdicts: list[_Verdict]


class GeminiClient(Protocol):
    """The one call this module needs - lets tests supply a fake without touching
    the real SDK."""

    def generate_content(self, *, model: str, contents: str, config: dict[str, Any]) -> Any: ...


_genai_client = None


def _client() -> GeminiClient:
    """Lazily create the SDK client, and keep it cached.

    Not just an optimisation: ``genai.Client`` closes its underlying HTTP client
    when garbage collected, and returning ``genai.Client(...).models`` without
    keeping the parent object alive let it get collected before the in-flight
    request finished, failing every call with "client has been closed". Caching it
    module-wide keeps a live reference for as long as the process runs.
    """
    global _genai_client
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is niet ingesteld")
    if _genai_client is None:
        from google import genai

        _genai_client = genai.Client(api_key=settings.gemini_api_key)
    return _genai_client.models


def merchant_history(
    db: Session, limit: int, excluded_categories: set[str] = frozenset()
) -> list[tuple[str, str]]:
    """The most established (merchant, category) pairs from your own categorised
    history - shown to the model as examples of how you actually categorise things.
    Sorted by how many transactions back each pattern, most representative first.

    ``excluded_categories`` (lower-cased names) drops votes for a catch-all category
    before picking each merchant's most common one - otherwise a merchant that was
    ever filed there for lack of a better option would teach the model that pattern,
    the exact bias excluding it from the prompt's category list is meant to avoid.
    """
    rows = db.execute(
        select(Transaction.counterparty_name, Transaction.description, Category.name)
        .join(Category, Category.id == Transaction.category_id)
        .where(Transaction.category_id.is_not(None))
    ).all()

    grouped: dict[str, Counter[str]] = defaultdict(Counter)
    for counterparty_name, description, category_name in rows:
        if category_name.strip().lower() in excluded_categories:
            continue
        key = merchant_group_key(counterparty_name, description)
        if key:
            grouped[key][category_name] += 1

    pairs = [(merchant, votes.most_common(1)[0][0]) for merchant, votes in grouped.items()]
    pairs.sort(key=lambda pair: -sum(grouped[pair[0]].values()))
    return pairs[:limit]


def _build_prompt(
    transactions: list[Transaction], categories: list[Category], history: list[tuple[str, str]]
) -> str:
    category_names = ", ".join(c.name for c in categories)
    history_lines = "\n".join(f"- {merchant} -> {category}" for merchant, category in history)
    transaction_lines = "\n".join(
        f"- id={t.id} tegenpartij={t.counterparty_name or '-'} "
        f"omschrijving={(t.description or '-')[:120]!r} bedrag={t.amount} "
        f"richting={'uitgave' if t.amount < 0 else 'inkomst'}"
        for t in transactions
    )
    return (
        "Je categoriseert Nederlandse banktransacties voor een persoonlijke "
        "huishoudadministratie.\n\n"
        "Toegestane categorieën (gebruik EXACT deze namen, verzin nooit een nieuwe):\n"
        f"{category_names}\n\n"
        "Voorbeelden van hoe deze gebruiker eerder heeft gecategoriseerd "
        "(tegenpartij/winkel -> categorie):\n"
        f"{history_lines}\n\n"
        "Beoordeel elke onderstaande transactie en kies de best passende categorie "
        'uit de toegestane lijst. Weet je het niet zeker, gebruik dan "GEEN" in '
        "plaats van te gokken. Geef bij elke transactie een korte reden in het "
        "Nederlands, en een confidence tussen 0 en 1 die aangeeft hoe zeker je van "
        "je keuze bent (1 = volledig zeker, bijvoorbeeld een bekende winkelketen; "
        "0.5 of lager = eigenlijk een gok). Wees eerlijk over een lage confidence in "
        "plaats van steeds een hoog getal te geven - daar wordt de suggestie juist "
        "nuttiger van.\n\n"
        "Transacties:\n"
        f"{transaction_lines}\n"
    )


def _generate_with_retry(
    client: GeminiClient, *, model: str, contents: str, config: dict[str, Any]
) -> Any:
    """One retry after a short pause for a transient error, then give up on this
    batch. Not exposed as a knob - a fixed, short retry is enough to ride out the
    kind of spike Gemini itself calls "usually temporary" without turning one flaky
    batch into a long hang for the person waiting on the button."""
    attempts = 2
    delay_seconds = 3.0
    for attempt in range(1, attempts + 1):
        try:
            return client.generate_content(model=model, contents=contents, config=config)
        except APIError as exc:
            if exc.code not in _RETRYABLE_STATUS_CODES or attempt == attempts:
                raise
            logger.warning(
                "Gemini gaf %s (%s), probeer opnieuw over %.0fs",
                exc.code,
                exc.status,
                delay_seconds,
            )
            time.sleep(delay_seconds)


class GenerationResult(NamedTuple):
    suggestions: list[AiSuggestion]
    # Batches that failed even after a retry - not an error by itself: whatever did
    # succeed is still returned. A non-zero count just means fewer transactions than
    # requested were judged, so calling code can tell you to try again.
    failed_batches: int


def _parse_response(response: Any) -> _Response:
    parsed = getattr(response, "parsed", None)
    if isinstance(parsed, _Response):
        return parsed
    # Structured-output parsing is a newer part of the SDK; fall back to the raw
    # JSON text so a client quirk degrades gracefully instead of losing the batch.
    return _Response.model_validate(json.loads(response.text))


def generations_last_30_days(db: Session, *, now: dt.datetime | None = None) -> int:
    """How many suggestions were generated in the last 30 days, on a rolling basis.

    Not a calendar month: a fixed 30-day window moves with "now" instead of jumping
    once at each month boundary, so it always reflects genuinely recent usage rather
    than a snapshot that goes stale for the first few weeks of every new month.
    """
    reference = now or dt.datetime.now(dt.UTC)
    window_start = reference - dt.timedelta(days=30)

    count = db.scalar(
        select(func.count())
        .select_from(AiSuggestion)
        .where(AiSuggestion.created_at >= window_start, AiSuggestion.created_at <= reference)
    )
    return count or 0


def still_open() -> ColumnElement[bool]:
    """A suggestion you can still act on.

    ``status == pending`` alone is not enough. A suggestion proposes a category for a
    transaction that has none; the moment the transaction gets one - by hand, by rule,
    by a later import - there is nothing left to decide, but the row stays pending
    because nothing goes back to close it.

    Deciding this on read rather than closing the row on write is deliberate. A
    category can be set from half a dozen places, and a rule that has to be remembered
    in each of them is a rule that will be missed in one of them. This way the answer
    is correct by construction, and it stays correct if the transaction is later
    emptied again - the suggestion simply becomes open once more.
    """
    return and_(
        AiSuggestion.status == SuggestionStatus.pending,
        AiSuggestion.transaction_id.in_(
            select(Transaction.id).where(Transaction.category_id.is_(None))
        ),
    )


def uncategorised_without_a_pending_suggestion(db: Session) -> list[Transaction]:
    """The default candidate pool for an unscoped "generate" run.

    Excludes internal transfers between your own accounts: those are conventionally
    left without a category (see the transaction list's own "Te categoriseren" filter,
    which hides them the same way), so offering AI suggestions for them would just be
    noise against transactions you were never going to categorise anyway. Selecting
    one by hand and asking for a suggestion still works - this exclusion only applies
    to the unscoped pool.
    """
    already_suggested = set(
        db.scalars(
            select(AiSuggestion.transaction_id).where(
                AiSuggestion.status == SuggestionStatus.pending
            )
        )
    )
    query = select(Transaction).where(
        Transaction.category_id.is_(None), Transaction.is_internal_transfer.is_(False)
    )
    return [row for row in db.scalars(query) if row.id not in already_suggested]


def generate_suggestions(
    db: Session,
    *,
    limit: int | None = None,
    transaction_ids: list[int] | None = None,
    client: GeminiClient | None = None,
) -> GenerationResult:
    """Ask the model for a category for a set of uncategorised transactions. Returns
    the suggestions created or refreshed, plus how many batches failed outright.

    With no ``transaction_ids``, the pool is every uncategorised transaction that does
    not already have a pending suggestion (see
    :func:`uncategorised_without_a_pending_suggestion`). Pass ``transaction_ids`` to
    judge an explicit selection instead - internal transfers and transactions that
    already have a pending suggestion are then included too, since picking them by
    hand is itself the override.

    Batched: one prompt covers ``settings.ai_categorization_batch_size`` transactions,
    so a large inbox becomes several requests rather than one unbounded one. A
    transaction the model was not confident about ("GEEN", or a category name outside
    the allowed list) is simply left without a suggestion - never guessed at. A batch
    that keeps failing (Gemini overloaded, rate limited, ...) is skipped rather than
    aborting the whole run, so the batches that did succeed are not thrown away.
    """
    if not is_configured():
        raise RuntimeError("AI-categorisatie is niet ingeschakeld of geconfigureerd")

    if transaction_ids is not None:
        candidates = list(
            db.scalars(
                select(Transaction).where(
                    Transaction.id.in_(transaction_ids), Transaction.category_id.is_(None)
                )
            )
        )
    else:
        candidates = uncategorised_without_a_pending_suggestion(db)
    if limit:
        candidates = candidates[:limit]
    if not candidates:
        return GenerationResult(suggestions=[], failed_batches=0)

    excluded = effective_excluded_categories(db)
    categories = [
        category
        for category in db.scalars(select(Category).where(Category.is_archived.is_(False)))
        if category.name.strip().lower() not in excluded
    ]
    by_name = {category.name.strip().lower(): category for category in categories}
    history = merchant_history(db, settings.ai_categorization_context_merchants, excluded)

    active_client = client or _client()
    model = effective_model(db)
    batch_size = max(1, effective_batch_size(db))
    confidence_threshold = effective_confidence_threshold(db)
    results: list[AiSuggestion] = []
    failed_batches = 0

    for start in range(0, len(candidates), batch_size):
        batch = candidates[start : start + batch_size]
        prompt = _build_prompt(batch, categories, history)
        try:
            response = _generate_with_retry(
                active_client,
                model=model,
                contents=prompt,
                config={
                    "response_mime_type": "application/json",
                    "response_schema": _Response,
                    "temperature": 0,
                },
            )
        except APIError as exc:
            logger.warning(
                "Batch vanaf %s overgeslagen na herhaalde fout (%s): %s", start, exc.code, exc
            )
            failed_batches += 1
            continue
        try:
            parsed = _parse_response(response)
        except (json.JSONDecodeError, ValueError) as exc:
            logger.warning("Kon AI-respons niet lezen voor batch vanaf %s: %s", start, exc)
            continue

        by_transaction_id = {transaction.id: transaction for transaction in batch}
        for verdict in parsed.verdicts:
            transaction = by_transaction_id.get(verdict.transaction_id)
            if transaction is None:
                continue  # the model echoed an id that was not part of this batch
            category = by_name.get(verdict.category.strip().lower())
            if category is None:
                continue  # "GEEN", or a name outside the allowed list
            if verdict.confidence < confidence_threshold:
                continue  # the model itself was not sure enough to clear your bar

            suggestion = db.scalar(
                select(AiSuggestion).where(AiSuggestion.transaction_id == transaction.id)
            )
            if suggestion is None:
                suggestion = AiSuggestion(transaction_id=transaction.id)
                db.add(suggestion)
            suggestion.category_id = category.id
            suggestion.reasoning = verdict.reasoning or None
            suggestion.confidence = verdict.confidence
            suggestion.model = model
            suggestion.status = SuggestionStatus.pending
            results.append(suggestion)

    db.flush()
    return GenerationResult(suggestions=results, failed_batches=failed_batches)
