"""AI categorisation service: prompt building, merchant history, and the response
parsing that turns a model's verdicts into ``AiSuggestion`` rows.

Every test injects a fake Gemini client (never the real SDK, never the network) via
``generate_suggestions(..., client=...)``.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass
from decimal import Decimal

import pytest
from google.genai.errors import APIError
from sqlalchemy import select

from app.config import settings
from app.models import (
    Account,
    AiSuggestion,
    AppState,
    Category,
    SourceType,
    SuggestionStatus,
    Transaction,
)
from app.seed import seed_categories
from app.services.ai_categorization import (
    _Response,
    _Verdict,
    effective_batch_size,
    effective_confidence_threshold,
    effective_excluded_categories_raw,
    effective_model,
    generate_suggestions,
    generations_last_30_days,
    is_configured,
    merchant_history,
)
from app.services.dedup import strong_key, weak_key


@dataclass
class _FakeResponse:
    parsed: _Response


def _api_error(
    code: int, status_text: str = "UNAVAILABLE", message: str = "overloaded"
) -> APIError:
    """Builds the exception the same shape the real SDK raises, e.g. for the 503 the
    user hit: {'error': {'code': 503, 'message': '...', 'status': 'UNAVAILABLE'}}."""
    return APIError(code, {"error": {"code": code, "message": message, "status": status_text}})


class _FakeClient:
    """Records the prompts it was asked to judge, and returns one canned verdict list
    per call - in order, so a multi-batch run can be asserted on precisely."""

    def __init__(self, verdicts_per_call: list[list[_Verdict]]):
        self._verdicts_per_call = list(verdicts_per_call)
        self.calls: list[str] = []

    def generate_content(self, *, model, contents, config):
        self.calls.append(contents)
        verdicts = self._verdicts_per_call.pop(0)
        return _FakeResponse(parsed=_Response(verdicts=verdicts))


class _FlakyClient:
    """Plays back a script of exceptions and/or canned verdict lists, in order - lets
    a test dictate exactly when a call fails and whether it then recovers."""

    def __init__(self, script: list[Exception | list[_Verdict]]):
        self._script = list(script)
        self.call_count = 0

    def generate_content(self, *, model, contents, config):
        self.call_count += 1
        item = self._script.pop(0)
        if isinstance(item, Exception):
            raise item
        return _FakeResponse(parsed=_Response(verdicts=item))


def _account(db) -> Account:
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="Betaalrekening")
    db.add(account)
    db.flush()
    return account


def _uncategorised(
    db, account, description, amount="-10.00", counterparty=None, is_internal_transfer=False
) -> Transaction:
    date = dt.date(2026, 6, 1)
    decimal_amount = Decimal(amount)
    row = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=decimal_amount,
        description=description,
        counterparty_name=counterparty,
        source_type=SourceType.knab_xls,
        is_internal_transfer=is_internal_transfer,
        dedup_hash=strong_key(account.iban, date, decimal_amount, None, counterparty, description),
        dedup_weak=weak_key(account.iban, date, decimal_amount, None, counterparty),
    )
    db.add(row)
    db.flush()
    return row


def _enable_ai(monkeypatch):
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")


def test_disabled_by_default(monkeypatch):
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", False)
    assert is_configured() is False


def test_generation_refuses_when_not_configured(db, monkeypatch):
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", False)
    with pytest.raises(RuntimeError):
        generate_suggestions(db)


def test_a_matching_verdict_creates_a_pending_suggestion(db, monkeypatch):
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    tx = _uncategorised(db, account, "ALDI 1234 AMSTERDAM", counterparty="Aldi")

    client = _FakeClient(
        [[_Verdict(transaction_id=tx.id, category="Boodschappen", reasoning="Supermarkt")]]
    )
    result = generate_suggestions(db, client=client)

    assert len(result.suggestions) == 1
    assert result.suggestions[0].transaction_id == tx.id
    assert result.suggestions[0].category_id == boodschappen.id
    assert result.suggestions[0].status is SuggestionStatus.pending
    assert result.failed_batches == 0
    # Nothing about the transaction itself changes - this is only a proposal.
    assert tx.category_id is None


def test_geen_produces_no_suggestion(db, monkeypatch):
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    tx = _uncategorised(db, account, "ONDUIDELIJKE BETALING")

    client = _FakeClient(
        [[_Verdict(transaction_id=tx.id, category="GEEN", reasoning="Onduidelijk")]]
    )
    result = generate_suggestions(db, client=client)

    assert result.suggestions == []
    assert db.scalar(select(AiSuggestion)) is None


def test_a_category_outside_the_allowed_list_is_ignored(db, monkeypatch):
    """The model must never invent a category - only ever pick from the real list."""
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    tx = _uncategorised(db, account, "IETS VREEMDS")

    client = _FakeClient(
        [[_Verdict(transaction_id=tx.id, category="Verzonnen Categorie", reasoning="?")]]
    )
    result = generate_suggestions(db, client=client)

    assert result.suggestions == []


def test_a_transaction_with_a_pending_suggestion_is_not_offered_again(db, monkeypatch):
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    tx = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

    client = _FakeClient(
        [[_Verdict(transaction_id=tx.id, category="Boodschappen", reasoning="eerste gok")]]
    )
    generate_suggestions(db, client=client)
    db.flush()
    assert db.scalar(select(AiSuggestion)).category_id == boodschappen.id

    # Running generation again must not re-judge a transaction that already has a
    # pending suggestion - no candidates left, so the client is never even called.
    client2 = _FakeClient([[]])
    result = generate_suggestions(db, client=client2)
    assert result.suggestions == []
    assert client2.calls == []
    assert len(list(db.scalars(select(AiSuggestion)))) == 1


def test_regenerating_an_existing_candidate_updates_the_row_in_place(db, monkeypatch):
    """Forcing a transaction back into the candidate pool (the way a "opnieuw
    beoordelen" action would) must update its existing row, never add a second one."""
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    uit_eten = db.scalar(select(Category).where(Category.name == "Uit eten"))
    tx = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

    client = _FakeClient(
        [[_Verdict(transaction_id=tx.id, category="Boodschappen", reasoning="eerste gok")]]
    )
    generate_suggestions(db, client=client)
    db.flush()

    from app.services import ai_categorization as module

    monkeypatch.setattr(module, "uncategorised_without_a_pending_suggestion", lambda db: [tx])
    client2 = _FakeClient(
        [[_Verdict(transaction_id=tx.id, category="Uit eten", reasoning="tweede gok")]]
    )
    generate_suggestions(db, client=client2)

    rows = list(db.scalars(select(AiSuggestion)))
    assert len(rows) == 1
    assert rows[0].category_id == uit_eten.id


def test_already_categorised_transactions_are_never_candidates(db, monkeypatch):
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    tx = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")
    tx.category_id = boodschappen.id
    db.flush()

    client = _FakeClient([[]])
    result = generate_suggestions(db, client=client)
    assert result.suggestions == []
    assert client.calls == []


def test_uncategorised_internal_transfers_are_excluded_from_the_unscoped_pool(db, monkeypatch):
    """Internal transfers are conventionally left without a category (same rule the
    transaction list's own "Te categoriseren" filter applies) - an unscoped run must
    not burn a request suggesting one."""
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    _uncategorised(db, account, "Naar spaarrekening", is_internal_transfer=True)
    normal = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

    client = _FakeClient([[]])
    generate_suggestions(db, client=client)

    assert len(client.calls) == 1
    assert f"id={normal.id} " in client.calls[0]
    assert "Naar spaarrekening" not in client.calls[0]


def test_a_selection_can_include_an_internal_transfer_or_a_pending_one(db, monkeypatch):
    """Picking transactions by hand is itself the override: unlike the unscoped pool,
    an explicit selection may include internal transfers and transactions that already
    carry a pending suggestion."""
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    transfer = _uncategorised(db, account, "Naar spaarrekening", is_internal_transfer=True)
    already_suggested = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

    generate_suggestions(
        db,
        client=_FakeClient(
            [
                [
                    _Verdict(
                        transaction_id=already_suggested.id, category="Boodschappen", reasoning="x"
                    )
                ]
            ]
        ),
    )
    db.flush()
    assert len(list(db.scalars(select(AiSuggestion)))) == 1

    client = _FakeClient(
        [
            [
                _Verdict(transaction_id=transfer.id, category="Boodschappen", reasoning="a"),
                _Verdict(
                    transaction_id=already_suggested.id, category="Boodschappen", reasoning="b"
                ),
            ]
        ]
    )
    result = generate_suggestions(
        db, client=client, transaction_ids=[transfer.id, already_suggested.id]
    )

    assert {s.transaction_id for s in result.suggestions} == {transfer.id, already_suggested.id}
    # The already-suggested transaction's row was updated, not duplicated.
    assert len(list(db.scalars(select(AiSuggestion)))) == 2
    assert all(s.category_id == boodschappen.id for s in result.suggestions)


def test_a_selection_still_skips_already_categorised_transactions(db, monkeypatch):
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    already_done = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")
    already_done.category_id = boodschappen.id
    db.flush()

    client = _FakeClient([[]])
    result = generate_suggestions(db, client=client, transaction_ids=[already_done.id])

    assert result.suggestions == []
    assert client.calls == []


def test_the_sdk_client_is_cached_not_recreated_on_every_call(monkeypatch):
    """Regression: returning a fresh client's ``.models`` without keeping the parent
    ``genai.Client`` alive let it get garbage-collected mid-request, which closes its
    HTTP client and fails the call with "client has been closed"."""
    from app.services import ai_categorization as module

    monkeypatch.setattr(module, "_genai_client", None)
    monkeypatch.setattr(module.settings, "gemini_api_key", "test-key")

    constructions = []

    class _FakeSdkClient:
        def __init__(self, api_key):
            constructions.append(api_key)
            self.models = object()

    monkeypatch.setattr("google.genai.Client", _FakeSdkClient)

    first = module._client()
    second = module._client()

    assert len(constructions) == 1
    assert first is second


def test_the_excluded_category_is_never_offered_to_the_model(db, monkeypatch):
    """ "Random dingen" is excluded by default - a catch-all category tempts an
    uncertain model into picking it instead of honestly saying "GEEN"."""
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    _uncategorised(db, account, "IETS ONDUIDELIJKS")

    client = _FakeClient([[]])
    generate_suggestions(db, client=client)

    assert "Random dingen" not in client.calls[0]
    assert "Boodschappen" in client.calls[0]  # a normal category is still offered


def test_a_verdict_for_the_excluded_category_is_ignored_regardless(db, monkeypatch):
    """Even if the model answers with it anyway (it was never told why, just that the
    name is not in the allowed list), the existing "not an allowed category" guard
    catches it - no suggestion is created."""
    _enable_ai(monkeypatch)
    seed_categories(db)
    account = _account(db)
    tx = _uncategorised(db, account, "IETS ONDUIDELIJKS")

    client = _FakeClient(
        [[_Verdict(transaction_id=tx.id, category="Random dingen", reasoning="?")]]
    )
    result = generate_suggestions(db, client=client)

    assert result.suggestions == []


def test_excluded_categories_are_configurable(db, monkeypatch):
    _enable_ai(monkeypatch)
    monkeypatch.setattr(
        "app.services.ai_categorization.settings.ai_categorization_excluded_categories",
        "Boodschappen",
    )
    seed_categories(db)
    account = _account(db)
    _uncategorised(db, account, "IETS ONDUIDELIJKS")

    client = _FakeClient([[]])
    generate_suggestions(db, client=client)

    assert "Boodschappen" not in client.calls[0]
    assert "Random dingen" in client.calls[0]  # only the configured name is excluded


def test_merchant_history_drops_votes_for_the_excluded_category(db):
    seed_categories(db)
    account = _account(db)
    random_dingen = db.scalar(select(Category).where(Category.name == "Random dingen"))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))

    # A merchant filed under the catch-all for lack of a better option must not teach
    # the model that pattern...
    only_random = _uncategorised(db, account, "ONBEKENDE WINKEL", counterparty="Onbekend")
    only_random.category_id = random_dingen.id
    # ...and a merchant with a real category alongside a stray catch-all pick must
    # resolve to the real one, not get skewed by the catch-all vote.
    for index, category in enumerate([random_dingen, boodschappen, boodschappen]):
        row = _uncategorised(db, account, f"ALDI {index}", counterparty="Aldi")
        row.category_id = category.id
    db.flush()

    excluded = {"random dingen"}
    history = merchant_history(db, limit=10, excluded_categories=excluded)

    assert not any(merchant == "onbekend" for merchant, _ in history)
    assert ("aldi", "Boodschappen") in history


def test_merchant_history_reflects_the_most_common_category_per_merchant(db):
    seed_categories(db)
    account = _account(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    for city in ("AMSTERDAM", "UTRECHT", "DELFT"):
        row = _uncategorised(db, account, f"ALDI {city}", counterparty="Aldi")
        row.category_id = boodschappen.id
    db.flush()

    history = merchant_history(db, limit=10)
    assert ("aldi", "Boodschappen") in history


def test_batching_splits_candidates_across_multiple_prompts(db, monkeypatch):
    _enable_ai(monkeypatch)
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_batch_size", 2)
    seed_categories(db)
    account = _account(db)
    txs = [_uncategorised(db, account, f"WINKEL {i}") for i in range(5)]

    client = _FakeClient([[], [], []])  # 5 candidates / batch size 2 -> 3 calls
    generate_suggestions(db, client=client)
    assert len(client.calls) == 3
    assert len(txs) == 5


def test_a_transient_error_is_retried_once_then_succeeds(db, monkeypatch):
    """The exact edge case reported in production: Gemini answers 503 UNAVAILABLE
    ("usually temporary, try again later") - a single retry should ride it out."""
    _enable_ai(monkeypatch)
    monkeypatch.setattr("app.services.ai_categorization.time.sleep", lambda _seconds: None)
    seed_categories(db)
    account = _account(db)
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    tx = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

    client = _FlakyClient(
        [
            _api_error(503),
            [_Verdict(transaction_id=tx.id, category="Boodschappen", reasoning="Supermarkt")],
        ]
    )
    result = generate_suggestions(db, client=client)

    assert client.call_count == 2
    assert result.failed_batches == 0
    assert len(result.suggestions) == 1
    assert result.suggestions[0].category_id == boodschappen.id


def test_a_batch_that_keeps_failing_is_skipped_not_fatal(db, monkeypatch):
    """A batch that is still failing after the retry is given up on - it must not
    blow up the whole request, and whatever other batches succeeded is kept."""
    _enable_ai(monkeypatch)
    monkeypatch.setattr("app.services.ai_categorization.time.sleep", lambda _seconds: None)
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_batch_size", 1)
    seed_categories(db)
    account = _account(db)
    broken = _uncategorised(db, account, "WINKEL A")
    fine = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

    client = _FlakyClient(
        [
            _api_error(503),
            _api_error(503),  # broken's batch: both attempts fail, gives up
            [_Verdict(transaction_id=fine.id, category="Boodschappen", reasoning="Supermarkt")],
        ]
    )
    result = generate_suggestions(db, client=client)

    assert client.call_count == 3
    assert result.failed_batches == 1
    assert [s.transaction_id for s in result.suggestions] == [fine.id]
    assert broken.category_id is None


def test_a_non_retryable_error_is_not_retried(db, monkeypatch):
    """An invalid API key or a bad request will not fix itself on a second try -
    retrying would just waste time waiting for the person at the button."""
    _enable_ai(monkeypatch)
    monkeypatch.setattr("app.services.ai_categorization.time.sleep", lambda _seconds: None)
    seed_categories(db)
    account = _account(db)
    _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

    client = _FlakyClient([_api_error(401, status_text="UNAUTHENTICATED", message="bad key")])
    result = generate_suggestions(db, client=client)

    assert client.call_count == 1  # no retry attempted
    assert result.failed_batches == 1
    assert result.suggestions == []


def _suggestion_at(db, transaction, category, created_at) -> AiSuggestion:
    row = AiSuggestion(
        transaction_id=transaction.id,
        category_id=category.id,
        reasoning="test",
        model="test-model",
        status=SuggestionStatus.pending,
        created_at=created_at,
    )
    db.add(row)
    db.flush()
    return row


class TestGenerationsLast30Days:
    def test_counts_within_the_rolling_window(self, db):
        seed_categories(db)
        account = _account(db)
        boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
        now = dt.datetime(2026, 9, 14, 12, 0, tzinfo=dt.UTC)

        today = _uncategorised(db, account, "VANDAAG")
        _suggestion_at(db, today, boodschappen, now)
        exactly_30_days_ago = _uncategorised(db, account, "PRECIES 30 DAGEN GELEDEN")
        _suggestion_at(db, exactly_30_days_ago, boodschappen, now - dt.timedelta(days=30))

        just_outside = _uncategorised(db, account, "31 DAGEN GELEDEN")
        _suggestion_at(db, just_outside, boodschappen, now - dt.timedelta(days=31))
        in_the_future = _uncategorised(db, account, "IN DE TOEKOMST")
        _suggestion_at(db, in_the_future, boodschappen, now + dt.timedelta(hours=1))

        assert generations_last_30_days(db, now=now) == 2

    def test_moves_with_now_instead_of_jumping_at_a_month_boundary(self, db):
        """Unlike a calendar month, the window shifts every day - crossing from
        August into September must not suddenly exclude late-August activity."""
        seed_categories(db)
        account = _account(db)
        boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))

        late_august = _uncategorised(db, account, "EIND AUGUSTUS")
        _suggestion_at(db, late_august, boodschappen, dt.datetime(2026, 8, 25, tzinfo=dt.UTC))

        # Crossing into September does not immediately drop it - a calendar-month
        # window would have, right at the 1st.
        assert generations_last_30_days(db, now=dt.datetime(2026, 9, 1, tzinfo=dt.UTC)) == 1
        # Exactly 30 days later (24 September): still just inside the window.
        assert generations_last_30_days(db, now=dt.datetime(2026, 9, 24, tzinfo=dt.UTC)) == 1
        # One more day: now outside the rolling 30-day window.
        assert generations_last_30_days(db, now=dt.datetime(2026, 9, 25, tzinfo=dt.UTC)) == 0

    def test_zero_when_nothing_was_generated(self, db):
        seed_categories(db)
        assert generations_last_30_days(db, now=dt.datetime(2026, 9, 14, tzinfo=dt.UTC)) == 0


class TestEffectiveSettings:
    """The three settings adjustable via /api/ai-suggestions/settings without a
    redeploy, stored as AppState rows. No row yet = fall back to the env default."""

    def test_falls_back_to_the_env_default_when_unset(self, db, monkeypatch):
        monkeypatch.setattr(
            "app.services.ai_categorization.settings.ai_categorization_batch_size", 40
        )
        monkeypatch.setattr("app.services.ai_categorization.settings.gemini_model", "env-model")
        monkeypatch.setattr(
            "app.services.ai_categorization.settings.ai_categorization_excluded_categories",
            "Random dingen",
        )

        assert effective_batch_size(db) == 40
        assert effective_model(db) == "env-model"
        assert effective_excluded_categories_raw(db) == "Random dingen"

    def test_an_appstate_row_overrides_the_default(self, db):
        db.add(AppState(key="ai_batch_size", value="10"))
        db.add(AppState(key="ai_model", value="gemini-custom"))
        db.add(AppState(key="ai_excluded_categories", value="Sparen, Beleggen"))
        db.flush()

        assert effective_batch_size(db) == 10
        assert effective_model(db) == "gemini-custom"
        assert effective_excluded_categories_raw(db) == "Sparen, Beleggen"

    def test_an_empty_row_is_treated_as_unset(self, db, monkeypatch):
        """The settings endpoint stores an empty value to mean "reset to default" -
        the reader must treat that the same as no row at all."""
        monkeypatch.setattr(
            "app.services.ai_categorization.settings.ai_categorization_batch_size", 40
        )
        db.add(AppState(key="ai_batch_size", value=""))
        db.add(AppState(key="ai_excluded_categories", value="   "))
        db.flush()

        assert effective_batch_size(db) == 40
        assert (
            effective_excluded_categories_raw(db) == settings.ai_categorization_excluded_categories
        )

    def test_a_non_numeric_batch_size_override_is_ignored(self, db, monkeypatch):
        """Defensive: the column is a plain string, so nothing stops bad data getting
        in some other way. Must not crash the whole generate flow over it."""
        monkeypatch.setattr(
            "app.services.ai_categorization.settings.ai_categorization_batch_size", 40
        )
        db.add(AppState(key="ai_batch_size", value="not-a-number"))
        db.flush()

        assert effective_batch_size(db) == 40

    def test_generate_suggestions_uses_the_overridden_model_and_batch_size(self, db, monkeypatch):
        _enable_ai(monkeypatch)
        monkeypatch.setattr(
            "app.services.ai_categorization.settings.ai_categorization_batch_size", 40
        )
        seed_categories(db)
        account = _account(db)
        db.add(AppState(key="ai_batch_size", value="1"))
        db.add(AppState(key="ai_model", value="gemini-custom"))
        db.flush()

        txs = [_uncategorised(db, account, f"WINKEL {i}") for i in range(3)]
        client = _FakeClient([[], [], []])  # batch size 1 -> one call per transaction
        generate_suggestions(db, client=client)

        assert len(client.calls) == 3
        assert len(txs) == 3


class TestConfidenceThreshold:
    def test_defaults_to_accepting_everything(self, db, monkeypatch):
        monkeypatch.setattr(
            "app.services.ai_categorization.settings.ai_categorization_confidence_threshold", 0.0
        )
        assert effective_confidence_threshold(db) == 0.0

    def test_an_appstate_row_overrides_the_default(self, db):
        db.add(AppState(key="ai_confidence_threshold", value="0.7"))
        db.flush()
        assert effective_confidence_threshold(db) == 0.7

    def test_an_out_of_range_override_is_ignored(self, db, monkeypatch):
        monkeypatch.setattr(
            "app.services.ai_categorization.settings.ai_categorization_confidence_threshold", 0.0
        )
        db.add(AppState(key="ai_confidence_threshold", value="1.5"))
        db.flush()
        assert effective_confidence_threshold(db) == 0.0

    def test_a_verdict_below_the_threshold_is_not_suggested(self, db, monkeypatch):
        _enable_ai(monkeypatch)
        seed_categories(db)
        account = _account(db)
        db.add(AppState(key="ai_confidence_threshold", value="0.6"))
        db.flush()
        tx = _uncategorised(db, account, "TWIJFELACHTIG")

        client = _FakeClient(
            [
                [
                    _Verdict(
                        transaction_id=tx.id,
                        category="Boodschappen",
                        reasoning="misschien",
                        confidence=0.4,
                    )
                ]
            ]
        )
        result = generate_suggestions(db, client=client)

        assert result.suggestions == []
        assert db.scalar(select(AiSuggestion)) is None

    def test_a_verdict_at_or_above_the_threshold_is_suggested_and_stored(self, db, monkeypatch):
        _enable_ai(monkeypatch)
        seed_categories(db)
        account = _account(db)
        boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
        db.add(AppState(key="ai_confidence_threshold", value="0.6"))
        db.flush()
        tx = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

        client = _FakeClient(
            [
                [
                    _Verdict(
                        transaction_id=tx.id,
                        category="Boodschappen",
                        reasoning="bekende winkel",
                        confidence=0.6,
                    )
                ]
            ]
        )
        result = generate_suggestions(db, client=client)

        assert len(result.suggestions) == 1
        assert result.suggestions[0].category_id == boodschappen.id
        assert float(result.suggestions[0].confidence) == 0.6

    def test_confidence_defaults_to_fully_confident_when_the_model_omits_it(self, db, monkeypatch):
        """Defensive: never let a missing field silently filter out a suggestion at
        any threshold above 0."""
        _enable_ai(monkeypatch)
        seed_categories(db)
        account = _account(db)
        db.add(AppState(key="ai_confidence_threshold", value="0.9"))
        db.flush()
        tx = _uncategorised(db, account, "ALDI 1234 AMSTERDAM")

        # No confidence field in the raw verdict payload at all.
        client = _FakeClient([[_Verdict(transaction_id=tx.id, category="Boodschappen")]])
        result = generate_suggestions(db, client=client)

        assert len(result.suggestions) == 1
