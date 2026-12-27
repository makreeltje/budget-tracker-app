"""What happens to an AI suggestion when the transaction it points at gets a category
some other way.

The live symptom that led here: "Alles accepteren (N)" never went away, because a
suggestion stayed ``pending`` forever once you had categorised the transaction by
hand. Pressing it then overwrote those hand-picked categories with the model's guess.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import get_db
from app.main import app
from app.models import (
    Account,
    AiSuggestion,
    Category,
    CategorySource,
    SourceType,
    SuggestionStatus,
    Transaction,
)
from app.seed import seed_categories
from app.services.dedup import strong_key, weak_key


@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def auth_client(client, db):
    client.post("/api/auth/bootstrap", json={"username": "jan", "password": "een-lang-wachtwoord"})
    seed_categories(db)
    db.flush()
    return client


@pytest.fixture
def account(db):
    account = Account(iban="NL10ASNB0000000303", bank="ASN", name="ASN Dagelijks")
    db.add(account)
    db.flush()
    return account


def _transaction(db, account, day, description="ALDI"):
    date = dt.date(2026, 9, day)
    amount = Decimal("-40.00")
    row = Transaction(
        account_id=account.id,
        booking_date=date,
        amount=amount,
        description=description,
        source_type=SourceType.asn_csv,
        dedup_hash=strong_key(account.iban, date, amount, None, None, "", day),
        dedup_weak=weak_key(account.iban, date, amount, None, None),
    )
    db.add(row)
    db.flush()
    return row


def _suggest(db, transaction, category_name="Uit eten"):
    category = db.scalar(select(Category).where(Category.name == category_name))
    row = AiSuggestion(
        transaction_id=transaction.id,
        category_id=category.id,
        confidence=Decimal("0.90"),
        model="test",
    )
    db.add(row)
    db.flush()
    return row


def _category(db, name):
    return db.scalar(select(Category).where(Category.name == name))


def _pending_count(auth_client) -> int:
    return auth_client.get("/api/ai-suggestions/status").json()["pending_count"]


def test_categorising_by_hand_closes_the_suggestion(auth_client, db, account):
    transaction = _transaction(db, account, 1)
    _suggest(db, transaction)
    assert _pending_count(auth_client) == 1

    auth_client.patch(
        f"/api/transactions/{transaction.id}",
        json={"category_id": _category(db, "Boodschappen").id},
    )

    assert _pending_count(auth_client) == 0
    assert auth_client.get("/api/ai-suggestions").json() == []


def test_accept_all_never_overwrites_a_category_you_chose_yourself(auth_client, db, account):
    """The dangerous half of the bug: a bulk action on a list nobody read row by row."""
    transaction = _transaction(db, account, 1)
    _suggest(db, transaction, "Uit eten")
    mine = _category(db, "Boodschappen")
    auth_client.patch(f"/api/transactions/{transaction.id}", json={"category_id": mine.id})

    response = auth_client.post("/api/ai-suggestions/accept-all", json={})

    assert response.json()["accepted"] == 0
    db.expire_all()
    after = db.get(Transaction, transaction.id)
    assert after.category_id == mine.id
    assert after.category_source == CategorySource.manual


def test_accept_all_still_fills_the_gaps_it_is_meant_to(auth_client, db, account):
    handled = _transaction(db, account, 1)
    open_one = _transaction(db, account, 2, description="RESTAURANT")
    _suggest(db, handled, "Uit eten")
    _suggest(db, open_one, "Uit eten")
    auth_client.patch(
        f"/api/transactions/{handled.id}", json={"category_id": _category(db, "Boodschappen").id}
    )

    assert auth_client.post("/api/ai-suggestions/accept-all", json={}).json()["accepted"] == 1

    db.expire_all()
    assert db.get(Transaction, open_one.id).category_source == CategorySource.ai
    assert db.get(Transaction, handled.id).category_source == CategorySource.manual


def test_a_suggestion_reopens_if_the_category_is_removed_again(auth_client, db, account):
    """Read-time, not write-time: nothing was destroyed when the gap closed, so the
    suggestion is simply open again once the gap returns."""
    transaction = _transaction(db, account, 1)
    _suggest(db, transaction)
    auth_client.patch(
        f"/api/transactions/{transaction.id}",
        json={"category_id": _category(db, "Boodschappen").id},
    )
    assert _pending_count(auth_client) == 0

    auth_client.patch(f"/api/transactions/{transaction.id}", json={"category_id": None})

    assert _pending_count(auth_client) == 1


def test_rejected_suggestions_stay_rejected_and_are_not_counted(auth_client, db, account):
    transaction = _transaction(db, account, 1)
    suggestion = _suggest(db, transaction)
    auth_client.post(f"/api/ai-suggestions/{suggestion.id}/reject", json={})

    assert _pending_count(auth_client) == 0
    db.expire_all()
    assert db.get(AiSuggestion, suggestion.id).status == SuggestionStatus.rejected
    # History is still readable by asking for it explicitly.
    assert len(auth_client.get("/api/ai-suggestions?status=rejected").json()) == 1


def test_the_transaction_list_can_filter_down_to_open_suggestions(auth_client, db, account):
    with_suggestion = _transaction(db, account, 1)
    _transaction(db, account, 2, description="GEEN SUGGESTIE")
    handled = _transaction(db, account, 3, description="AL GEDAAN")
    _suggest(db, with_suggestion)
    _suggest(db, handled)
    auth_client.patch(
        f"/api/transactions/{handled.id}", json={"category_id": _category(db, "Boodschappen").id}
    )

    body = auth_client.get("/api/transactions?has_ai_suggestion=true").json()

    assert body["total"] == 1
    assert [row["id"] for row in body["items"]] == [with_suggestion.id]


def test_a_proposal_on_an_internal_transfer_is_both_counted_and_findable(auth_client, db, account):
    """The live symptom: badge said 4, the filter showed nothing.

    "AI-suggesties voor selectie" deliberately accepts internal transfers, so a proposal
    can land on one. The transaction list hides uncategorised internal transfers by
    default, so the count and the list disagreed - and the four proposals were
    unreachable.
    """
    transfer = _transaction(db, account, 1, description="Naar spaarrekening")
    transfer.is_internal_transfer = True
    db.flush()
    _suggest(db, transfer)

    assert _pending_count(auth_client) == 1

    body = auth_client.get("/api/transactions?has_ai_suggestion=true").json()
    assert body["total"] == 1
    assert [row["id"] for row in body["items"]] == [transfer.id]


def test_the_ai_filter_does_not_drag_in_other_internal_transfers(auth_client, db, account):
    """Including internal transfers is scoped to this filter, not a blanket override."""
    transfer = _transaction(db, account, 1, description="Naar spaarrekening")
    transfer.is_internal_transfer = True
    plain = _transaction(db, account, 2, description="Andere overboeking")
    plain.is_internal_transfer = True
    db.flush()
    _suggest(db, transfer)

    body = auth_client.get("/api/transactions?has_ai_suggestion=true").json()
    assert [row["id"] for row in body["items"]] == [transfer.id]

    # Without the filter the default still hides both of them.
    body = auth_client.get("/api/transactions").json()
    assert body["total"] == 0
