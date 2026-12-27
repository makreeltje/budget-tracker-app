"""Demo mode: a public instance with invented data.

The property that keeps real data safe is deployment-level - a demo instance runs
against its own database and holds no credentials for the real one. These tests cover
the app-level consequences of the flag, which are the parts that could regress.
"""

import datetime as dt
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.models import Account, CategoryRule, RecurringSeries, Transaction, User
from app.services import demo
from app.services.balances import find_balance_gaps


@pytest.fixture
def client(db):
    """Same shape as in test_api: no startup hook, so seeding cannot escape the
    per-test transaction."""
    from fastapi.testclient import TestClient

    from app.db import get_db
    from app.main import app

    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def auth_client(client, db):
    from app.seed import seed_categories

    client.post(
        "/api/auth/bootstrap",
        json={"username": "jan", "password": "een-lang-wachtwoord"},
    )
    seed_categories(db)
    db.flush()
    return client


@pytest.fixture
def demo_mode(monkeypatch):
    monkeypatch.setattr("app.config.settings.demo_mode", True)
    return True


def test_generating_demo_data_is_refused_unless_demo_mode_is_on(db):
    """The reset truncates every table, so running it against a real database would
    destroy it. Nothing about the call site should decide that - the flag does."""
    with pytest.raises(RuntimeError, match="DEMO_MODE"):
        demo.reset(db)


def test_a_demo_reset_produces_a_usable_dataset(db, demo_mode):
    counts = demo.reset(db)

    assert counts["transactions"] > 100, "a demo with a handful of rows shows nothing"
    assert counts["accounts"] == 2

    # It went through the real import pipeline, so the things that depend on that work.
    accounts = {row.iban: row for row in db.scalars(select(Account))}
    assert demo.CURRENT_IBAN in accounts
    assert accounts[demo.SAVINGS_IBAN].include_in_budget is False

    assert db.scalar(select(User.username)) == "demo"
    assert len(list(db.scalars(select(CategoryRule.id)))) > 0
    assert len(list(db.scalars(select(RecurringSeries.id)))) > 0, "no recurring costs detected"

    categorised = [row for row in db.scalars(select(Transaction)) if row.category_id is not None]
    assert len(categorised) > 0, "the seeded rules categorised nothing"


def test_demo_balances_chain_without_gaps(db, demo_mode):
    """The generated export carries a running balance per row, exactly like ASN's. If
    those did not add up the app would flag its own demo as an incomplete import."""
    demo.reset(db)
    ids = [row.id for row in db.scalars(select(Account))]
    assert find_balance_gaps(db, ids) == []


def test_demo_marks_transfers_between_the_two_demo_accounts_as_internal(db, demo_mode):
    demo.reset(db)
    internal = [row for row in db.scalars(select(Transaction)) if row.is_internal_transfer]
    assert len(internal) > 0, "saving into your own account should not read as an expense"


def test_a_reset_replaces_rather_than_appends(db, demo_mode):
    first = demo.reset(db)
    second = demo.reset(db)
    assert first["transactions"] == second["transactions"]


def test_the_generated_ledger_never_invents_an_impossible_balance(db, demo_mode):
    """A demo that shows a negative current account is a distraction, not a feature."""
    demo.reset(db)
    current = db.scalar(select(Account).where(Account.iban == demo.CURRENT_IBAN))
    rows = list(
        db.scalars(
            select(Transaction)
            .where(Transaction.account_id == current.id)
            .order_by(Transaction.booking_date, Transaction.id)
        )
    )
    for row in rows:
        assert Decimal(row.balance_before) >= 0, f"negatief saldo op {row.booking_date}"


def test_demo_data_covers_a_stretch_of_months(db, demo_mode):
    demo.reset(db)
    dates = [row.booking_date for row in db.scalars(select(Transaction))]
    span = max(dates) - min(dates)
    assert span > dt.timedelta(days=200), "too short a history to show a trend"


# --------------------------------------------------------------------------------
# What a public instance must refuse
# --------------------------------------------------------------------------------
def test_demo_mode_lets_a_visitor_in_without_a_session(client, db, demo_mode):
    """A public link has nobody to log in. Safe only because the instance owns its own
    database; see the module docstring."""
    demo.reset(db)
    assert client.get("/api/auth/me").status_code == 200
    assert client.get("/api/auth/options").json()["demo_mode"] is True
    assert client.get("/api/transactions").status_code == 200


def test_without_demo_mode_an_anonymous_caller_is_still_refused(client, db):
    """The fallback must not leak into a normal instance."""
    assert client.get("/api/transactions").status_code == 401
    assert client.get("/api/auth/options").json()["demo_mode"] is False


def test_demo_mode_refuses_ai_generation(auth_client, monkeypatch):
    """Billable per call, on a public URL - refused even if a key were configured."""
    monkeypatch.setattr("app.config.settings.demo_mode", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")

    response = auth_client.post("/api/ai-suggestions/generate", json={})
    assert response.status_code == 403


def test_demo_mode_refuses_a_backup_restore_but_still_exports(auth_client, monkeypatch):
    monkeypatch.setattr("app.config.settings.demo_mode", True)

    restore = auth_client.post(
        "/api/backup/import?confirm=true",
        files=[("file", ("backup.json", b"{}", "application/json"))],
    )
    assert restore.status_code == 403
    # Exporting only ever hands out invented data, so it stays available.
    assert auth_client.get("/api/backup/export").status_code == 200


def test_the_reset_endpoint_is_invisible_outside_demo_mode(auth_client, db):
    """The one endpoint that truncates every table on purpose. On a real instance it
    must not exist - not even as a 403 that confirms it is there."""
    from sqlalchemy import func

    before = db.scalar(select(func.count()).select_from(Transaction))
    assert auth_client.post("/api/demo/reset").status_code == 404
    assert db.scalar(select(func.count()).select_from(Transaction)) == before


def test_the_reset_endpoint_rebuilds_the_demo(client, db, demo_mode):
    demo.reset(db)
    # Wreck it the way a visitor would.
    for row in db.scalars(select(Transaction).limit(20)):
        db.delete(row)
    db.flush()
    damaged = len(list(db.scalars(select(Transaction.id))))

    response = client.post("/api/demo/reset")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

    restored = len(list(db.scalars(select(Transaction.id))))
    assert restored > damaged
    assert restored == response.json()["transactions"]
