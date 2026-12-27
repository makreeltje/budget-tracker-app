"""HTTP-level checks: the routers, auth and the upload endpoint."""

import datetime as dt
import urllib.parse
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import get_db
from app.main import app
from app.models import Account, Budget, Category, CategoryRule, RecurringSeries, Transaction
from app.seed import seed_categories
from app.services.backup import SCHEMA_VERSION
from tests import factories


@pytest.fixture
def client(db):
    """A client that does *not* run the app's startup hook.

    Startup seeds the database through its own session and commits, which would write
    outside the transaction each test is rolled back in and leak into the next one.
    Tests that need starting categories call `seed_categories` themselves.
    """
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def auth_client(client, db):
    client.post(
        "/api/auth/bootstrap",
        json={"username": "jan", "password": "een-lang-wachtwoord"},
    )
    seed_categories(db)
    db.flush()
    return client


def test_health_needs_no_session(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_protected_endpoints_reject_anonymous_callers(client):
    assert client.get("/api/transactions").status_code == 401
    assert client.get("/api/reports/dashboard").status_code == 401


def test_bootstrap_then_login_then_me(client):
    options = client.get("/api/auth/options").json()
    assert options["needs_bootstrap"] is True

    created = client.post(
        "/api/auth/bootstrap", json={"username": "jan", "password": "een-lang-wachtwoord"}
    )
    assert created.status_code == 200
    assert client.get("/api/auth/me").json()["username"] == "jan"

    # A second bootstrap must not be possible once an account exists.
    assert (
        client.post(
            "/api/auth/bootstrap", json={"username": "mallory", "password": "ook-een-wachtwoord"}
        ).status_code
        == 409
    )

    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401

    assert (
        client.post("/api/auth/login", json={"username": "jan", "password": "fout"}).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/login", json={"username": "jan", "password": "een-lang-wachtwoord"}
        ).status_code
        == 200
    )


def test_upload_reports_imported_and_duplicate_counts(auth_client):
    files = [
        ("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel")),
        ("files", ("asn.csv", factories.asn_csv(), "text/csv")),
    ]
    response = auth_client.post("/api/imports/upload", files=files)
    assert response.status_code == 200
    body = response.json()
    assert body["totals"]["imported"] == 7
    assert body["totals"]["duplicates"] == 0

    again = auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    assert again.json()["totals"] == {
        "files": 1,
        "rows_total": 3,
        "imported": 0,
        "duplicates": 3,
        "failed": 0,
        "auto_categorised": 0,
        "uncategorised": 0,
        "categories_adopted": 0,
    }


def test_upload_of_an_unknown_format_explains_what_was_expected(auth_client):
    response = auth_client.post(
        "/api/imports/upload",
        files=[("files", ("raar.csv", b"a;b;c\r\n1;2;3\r\n", "text/csv"))],
    )
    assert response.status_code == 422
    assert "Onbekende bestandsstructuur" in response.json()["detail"]


def test_zip_upload_is_expanded_into_one_report_per_account(auth_client):
    response = auth_client.post(
        "/api/imports/upload",
        files=[("files", ("ASN.zip", factories.asn_zip(), "application/zip"))],
    )
    body = response.json()
    assert len(body["files"]) == 2
    assert body["totals"]["imported"] == 5


def test_transaction_filters_and_inbox(auth_client):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    inbox = auth_client.get("/api/transactions", params={"uncategorised": True}).json()
    assert inbox["total"] == 3

    debits = auth_client.get("/api/transactions", params={"direction": "debit"}).json()
    assert debits["total"] == 2

    search = auth_client.get("/api/transactions", params={"q": "ALDI"}).json()
    assert search["total"] == 1
    assert search["items"][0]["account_iban"] == "NL43KNAB0000000101"
    assert search["items"][0]["bank"] == "KNAB"


def test_uncategorised_groups_collapses_by_merchant_and_suggests_a_category(auth_client, db):
    """Reproduces the real measurement (docs/roadmap.md, 2026-09-15): a real inbox of
    136 rows was actually 18 decisions once grouped by merchant, 81% of which had
    already been tagged elsewhere. Zorgplus here: 3 already-categorised (Rekeningen) +
    2 new, uncategorised - one group, count 2, with a suggestion. Bouwmarkt: a single,
    isolated uncategorised row with no history at all - its own group, no suggestion.
    """
    rows = [
        [
            "NL43KNAB0000000101",
            f"0{index}-01-2024",
            "EUR",
            "D",
            "20,00",
            "",
            "",
            f"0{index}-01-2024",
            "Betaalautomaat",
            "Zorgplus Zorgverzekeraar",
            tag,
        ]
        for index, tag in enumerate(["Rekeningen", "Rekeningen", "Rekeningen", "", ""], start=1)
    ]
    rows.append(
        [
            "NL43KNAB0000000101",
            "06-01-2024",
            "EUR",
            "D",
            "45,00",
            "",
            "",
            "06-01-2024",
            "Betaalautomaat",
            "Bouwmarkt Totaal",
            "",
        ]
    )
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("Invoer BANK.csv", factories.sheets_csv(rows), "text/csv"))],
    )

    groups = auth_client.get("/api/transactions/uncategorised-groups").json()
    by_label = {g["label"]: g for g in groups}
    assert set(by_label) == {"Zorgplus Zorgverzekeraar", "Bouwmarkt Totaal"}

    zorgplus = by_label["Zorgplus Zorgverzekeraar"]
    assert zorgplus["count"] == 2
    assert zorgplus["total_amount"] == "-40.00"
    assert len(zorgplus["transaction_ids"]) == 2
    assert zorgplus["suggested_category_name"] == "Rekeningen"

    bouwmarkt = by_label["Bouwmarkt Totaal"]
    assert bouwmarkt["count"] == 1
    assert bouwmarkt["suggested_category_id"] is None

    # Sorted by impact, biggest group first.
    assert [g["label"] for g in groups] == ["Zorgplus Zorgverzekeraar", "Bouwmarkt Totaal"]


def test_uncategorised_groups_skips_a_merchant_with_a_mixed_history(auth_client):
    rows = [
        [
            "NL43KNAB0000000101",
            f"0{index}-01-2024",
            "EUR",
            "D",
            "20,00",
            "",
            "",
            f"0{index}-01-2024",
            "Betaalautomaat",
            "Gemengde Winkel",
            tag,
        ]
        for index, tag in enumerate(["Boodschappen", "Uit eten", ""], start=1)
    ]
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("Invoer BANK.csv", factories.sheets_csv(rows), "text/csv"))],
    )

    groups = auth_client.get("/api/transactions/uncategorised-groups").json()
    assert len(groups) == 1
    assert groups[0]["suggested_category_id"] is None


def test_uncategorised_groups_respects_the_account_filter(auth_client, db):
    rows = [
        [
            "NL43KNAB0000000101",
            "01-01-2024",
            "EUR",
            "D",
            "20,00",
            "",
            "",
            "01-01-2024",
            "Betaalautomaat",
            "Belbedrijf Mobiel",
            "",
        ]
    ]
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("Invoer BANK.csv", factories.sheets_csv(rows), "text/csv"))],
    )
    account = db.scalar(select(Account).where(Account.iban == "NL43KNAB0000000101"))

    same_account = auth_client.get(
        "/api/transactions/uncategorised-groups", params={"account_ids": [account.id]}
    ).json()
    assert len(same_account) == 1

    other_account = auth_client.get(
        "/api/transactions/uncategorised-groups", params={"account_ids": [account.id + 1]}
    ).json()
    assert other_account == []


def test_an_isolated_manual_categorisation_proposes_no_rule(auth_client, db):
    """One correction with nothing else in the database matching the same pattern is
    not enough support to trust - the same minimum `derive_suggestions` applies (see
    docs/roadmap.md: single-match suggestions were 71% of the noise)."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))

    response = auth_client.patch(
        f"/api/transactions/{aldi.id}", json={"category_id": boodschappen.id}
    )
    body = response.json()
    assert body["transaction"]["category_id"] == boodschappen.id
    assert body["transaction"]["category_source"] == "manual"
    assert body["suggestion"] is None
    assert auth_client.get("/api/rules/suggestions").json() == []


def test_manual_categorisation_returns_a_rule_suggestion_once_theres_real_support(auth_client, db):
    # Two ALDI transactions already on the right category from an earlier import.
    rows = [
        [
            "NL43KNAB0000000101",
            f"0{index}-01-2024",
            "EUR",
            "D",
            "20,00",
            "",
            "",
            f"0{index}-01-2024",
            "Betaalautomaat",
            f"ALDI {index}00 {city}",
            "Boodschappen",
        ]
        for index, city in enumerate(["UTRECHT", "DELFT"], start=1)
    ]
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("Invoer BANK.csv", factories.sheets_csv(rows), "text/csv"))],
    )
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%Pasvolgnr%")))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))

    response = auth_client.patch(
        f"/api/transactions/{aldi.id}", json={"category_id": boodschappen.id}
    )
    body = response.json()
    assert body["suggestion"]["pattern"].lower().startswith("aldi")
    assert body["suggestion"]["occurrences"] == 3
    assert body["suggestion"]["purity"] == 1.0

    # The suggestion is a proposal: no rule exists until it is accepted.
    assert auth_client.get("/api/rules").json() == []
    suggestions = auth_client.get("/api/rules/suggestions").json()
    assert len(suggestions) == 1

    accepted = auth_client.post(f"/api/rules/suggestions/{suggestions[0]['id']}/accept", json={})
    assert accepted.status_code == 200
    body = accepted.json()
    assert body["rule"]["pattern"].lower().startswith("aldi")
    assert body["updated"] == 0  # both other ALDI rows were already categorised
    assert body["previous"] == []
    assert len(auth_client.get("/api/rules").json()) == 1


def test_rule_preview_does_not_change_anything(auth_client, db):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    preview = auth_client.post(
        "/api/rules/preview",
        json={"name": "ALDI", "category_id": boodschappen.id, "pattern": "ALDI"},
    ).json()
    assert preview["matches"] == 1
    assert auth_client.get("/api/transactions", params={"uncategorised": True}).json()["total"] == 3


def test_rule_preview_flags_an_overlapping_existing_rule(auth_client, db):
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    existing = auth_client.post(
        "/api/rules",
        json={"name": "rente -> Rekeningen", "category_id": boodschappen.id, "pattern": "rente"},
    ).json()

    preview = auth_client.post(
        "/api/rules/preview",
        json={
            "name": "test",
            "category_id": boodschappen.id,
            "pattern": "rente over positief saldo tot",
        },
    ).json()
    assert [r["id"] for r in preview["conflicting_rules"]] == [existing["id"]]

    unrelated = auth_client.post(
        "/api/rules/preview",
        json={"name": "test", "category_id": boodschappen.id, "pattern": "Belbedrijf"},
    ).json()
    assert unrelated["conflicting_rules"] == []


def test_rule_stats_reports_overlap_and_rule_driven_categorisation(auth_client, db):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))

    baseline = auth_client.get("/api/rules/stats").json()
    assert baseline == {
        "active_rules": 0,
        "rule_categorised": 0,
        "categorised_total": 0,
        "pending_suggestions": 0,
        "overlapping_rule_ids": [],
    }

    first = auth_client.post(
        "/api/rules",
        json={"name": "ALDI -> Boodschappen", "category_id": boodschappen.id, "pattern": "ALDI"},
    ).json()
    after_one_rule = auth_client.get("/api/rules/stats").json()
    assert after_one_rule["active_rules"] == 1
    assert after_one_rule["rule_categorised"] == 1  # the one ALDI transaction, applied on create
    assert after_one_rule["categorised_total"] == 1
    assert after_one_rule["overlapping_rule_ids"] == []

    second = auth_client.post(
        "/api/rules",
        json={
            "name": "ALDI 1234 -> Boodschappen",
            "category_id": boodschappen.id,
            "pattern": "ALDI 1234",
        },
    ).json()
    overlapping = auth_client.get("/api/rules/stats").json()
    assert sorted(overlapping["overlapping_rule_ids"]) == sorted([first["id"], second["id"]])


def test_a_rejected_suggestion_can_be_reconsidered(auth_client, db):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    aldi.category_id = boodschappen.id
    db.commit()

    suggestion_id = auth_client.post(
        "/api/rules/suggestions/derive", json={"min_occurrences": 1, "min_purity": 0}
    ).json()[0]["id"]

    auth_client.post(f"/api/rules/suggestions/{suggestion_id}/reject")
    assert auth_client.get("/api/rules/suggestions").json() == []
    rejected = auth_client.get("/api/rules/suggestions", params={"status": "rejected"}).json()
    assert [s["id"] for s in rejected] == [suggestion_id]

    reconsidered = auth_client.post(f"/api/rules/suggestions/{suggestion_id}/reconsider").json()
    assert reconsidered["status"] == "pending"
    assert [s["id"] for s in auth_client.get("/api/rules/suggestions").json()] == [suggestion_id]
    assert auth_client.get("/api/rules/suggestions", params={"status": "rejected"}).json() == []


def test_categories_are_editable_not_hardcoded(auth_client):
    seeded = auth_client.get("/api/categories").json()
    assert {"Boodschappen", "Hypotheek", "Inkomen"} <= {row["name"] for row in seeded}

    created = auth_client.post(
        "/api/categories", json={"name": "Huisdieren", "kind": "expense", "color": "#ff0000"}
    )
    assert created.status_code == 201
    category_id = created.json()["id"]

    assert auth_client.post("/api/categories", json={"name": "huisdieren"}).status_code == 409

    renamed = auth_client.patch(f"/api/categories/{category_id}", json={"name": "Hond"})
    assert renamed.json()["name"] == "Hond"
    assert auth_client.delete(f"/api/categories/{category_id}").status_code == 200


def test_category_list_says_what_deleting_would_take_along(auth_client, db):
    # Regression: deleting a category cascades to its rules and budgets (ondelete=CASCADE),
    # but the confirmation only mentioned transactions - deleting "Rekeningen" on the demo
    # data silently removed 5 rules. The list now carries the counts the question needs.
    category = Category(name="Huisdieren", kind="expense")
    db.add(category)
    db.flush()
    db.add(CategoryRule(name="Dierenarts", category_id=category.id, pattern="dierenarts"))
    db.add_all(
        [Budget(category_id=category.id, year=2026, month=m, amount=Decimal("40")) for m in (1, 2)]
    )
    db.flush()

    row = next(r for r in auth_client.get("/api/categories").json() if r["id"] == category.id)
    assert row["rule_count"] == 1
    assert row["budget_count"] == 2

    auth_client.delete(f"/api/categories/{category.id}")
    assert db.scalar(select(CategoryRule).where(CategoryRule.category_id == category.id)) is None


def test_budget_roundtrip_and_year_copy(auth_client, db):
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    auth_client.put(
        "/api/budgets",
        json={"category_id": boodschappen.id, "year": 2026, "month": 1, "amount": "400.00"},
    )
    assert len(auth_client.get("/api/budgets", params={"year": 2026}).json()) == 1

    auth_client.post("/api/budgets/copy-year", json={"from_year": 2026, "to_year": 2027})
    copied = auth_client.get("/api/budgets", params={"year": 2027}).json()
    assert copied[0]["amount"] == "400.00"

    # Money is an exact decimal string everywhere in the API, never a float.
    overview = auth_client.get("/api/reports/budget-overview", params={"year": 2026}).json()
    row = next(item for item in overview["categories"] if item["name"] == "Boodschappen")
    assert row["months"][0]["budget"] == "400.00"
    assert row["months"][0]["actual"] == "0.00"


def test_a_budget_cell_can_be_emptied_again(auth_client, db):
    """Clearing a cell must remove the budget, not set it to zero."""
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    auth_client.put(
        "/api/budgets",
        json={"category_id": boodschappen.id, "year": 2026, "month": 3, "amount": "400.00"},
    )
    assert len(auth_client.get("/api/budgets", params={"year": 2026}).json()) == 1

    cleared = auth_client.delete(
        "/api/budgets/cell",
        params={"category_id": boodschappen.id, "year": 2026, "month": 3},
    )
    assert cleared.status_code == 200
    assert auth_client.get("/api/budgets", params={"year": 2026}).json() == []

    overview = auth_client.get("/api/reports/budget-overview", params={"year": 2026}).json()
    row = next(item for item in overview["categories"] if item["name"] == "Boodschappen")
    assert row["months"][2]["budget"] is None


def test_import_history_is_listed_and_detailed(auth_client):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    batches = auth_client.get("/api/imports")
    assert batches.status_code == 200
    assert batches.json()[0]["rows_imported"] == 3
    assert batches.json()[0]["status"] == "completed"

    detail = auth_client.get(f"/api/imports/{batches.json()[0]['id']}")
    assert detail.status_code == 200
    assert detail.json()["batch"]["filename"] == "knab.xls"
    assert "warnings" in detail.json()["details"]


def test_import_can_be_rolled_back(auth_client):
    upload = auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    ).json()
    batch_id = upload["files"][0]["batch_id"]
    assert auth_client.get("/api/transactions").json()["total"] == 3

    removed = auth_client.delete(f"/api/imports/{batch_id}").json()
    assert removed["deleted_transactions"] == 3
    assert auth_client.get("/api/transactions").json()["total"] == 0


def test_recurring_endpoint_refreshes_and_lists(auth_client):
    rows = []
    for month in range(1, 8):
        rows.append(
            [
                f"05-{month:02d}-2026",
                "NL10ASNB0000000303",
                "NL86INGB0000000606",
                "Spotify AB",
                "",
                "",
                "",
                "EUR",
                "100,00",
                "EUR",
                "-10,99",
                f"05-{month:02d}-2026",
                f"05-{month:02d}-2026",
                "7917",
                "EIC",
                "0001",
                "",
                "Spotify Premium",
                "12",
            ]
        )
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("asn.csv", factories.asn_csv(rows), "text/csv"))],
    )
    refreshed = auth_client.post("/api/recurring/refresh").json()
    assert any(
        row["label"] == "Spotify AB" and row["cadence"] == "maandelijks" for row in refreshed
    )
    listed = auth_client.get("/api/recurring").json()
    assert listed
    assert all(row["bank"] == "ASN" for row in listed if row["account_name"])


def test_the_list_says_whether_a_series_has_stopped(auth_client, db):
    """The page used to show the stored ``next_expected`` while the dashboard used the
    stepped-forward one, so the two disagreed about a series that had stopped. Both read
    the same computed fields now."""
    account = Account(iban="NL10ASNB0000000303", bank="ASN", name="ASN Betaal")
    db.add(account)
    db.flush()
    stopped = RecurringSeries(
        series_key="gestopt",
        match_key="iban:NL86INGB0000000606",
        label="Opgezegd abonnement",
        account_id=account.id,
        occurrences=6,
        average_amount=Decimal("9.99"),
        min_amount=Decimal("9.99"),
        max_amount=Decimal("9.99"),
        median_interval_days=30,
        cadence="maandelijks",
        direction="debit",
        confidence=Decimal("0.9"),
        first_seen=dt.date(2024, 1, 1),
        last_seen=dt.date(2024, 6, 1),
        next_expected=dt.date(2024, 7, 1),
    )
    db.add(stopped)
    db.flush()

    row = next(
        item
        for item in auth_client.get("/api/recurring").json()
        if item["label"] == "Opgezegd abonnement"
    )

    assert row["is_stopped"] is True
    assert row["expected_on"] is None
    assert row["days_silent"] > 300
    # The raw snapshot is still there; it is simply not what the page shows any more.
    assert row["next_expected"] == "2024-07-01"


def test_a_selection_of_transactions_can_be_cleared_in_bulk(auth_client, db):
    """Needed to undo a categorisation you no longer want on a whole range at once."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    ids = [row.id for row in db.scalars(select(Transaction))]

    auth_client.post(
        "/api/transactions/bulk-categorise",
        json={"transaction_ids": ids, "category_id": boodschappen.id},
    )
    assert auth_client.get("/api/transactions", params={"uncategorised": True}).json()["total"] == 0

    cleared = auth_client.post(
        "/api/transactions/bulk-categorise",
        json={"transaction_ids": ids, "category_id": None},
    )
    assert cleared.json()["updated"] == len(ids)
    inbox = auth_client.get("/api/transactions", params={"uncategorised": True}).json()
    assert inbox["total"] == len(ids)


def test_bulk_categorise_reports_previous_categories_for_undo(auth_client, db):
    """/bulk-categorise must remember what each transaction had before, since a
    selection rarely shares a single previous category to restore to."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    vakantie = db.scalar(select(Category).where(Category.name == "Vakantie"))
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    zorgplus = db.scalar(
        select(Transaction).where(Transaction.counterparty_name.ilike("%Zorgplus%"))
    )
    auth_client.patch(f"/api/transactions/{aldi.id}", json={"category_id": vakantie.id})

    ids = [row.id for row in db.scalars(select(Transaction))]
    applied = auth_client.post(
        "/api/transactions/bulk-categorise",
        json={"transaction_ids": ids, "category_id": boodschappen.id},
    ).json()
    previous = {row["transaction_id"]: row["category_id"] for row in applied["previous"]}
    assert previous[aldi.id] == vakantie.id
    assert previous[zorgplus.id] is None

    restored = auth_client.post(
        "/api/transactions/bulk-restore", json={"items": applied["previous"]}
    ).json()
    assert restored["updated"] == len(ids)

    aldi_after = auth_client.get(f"/api/transactions/{aldi.id}").json()["transaction"]
    zorgplus_after = auth_client.get(f"/api/transactions/{zorgplus.id}").json()["transaction"]
    assert aldi_after["category_id"] == vakantie.id
    assert zorgplus_after["category_id"] is None


def test_accept_all_pending_ai_suggestions_in_one_call(auth_client, db, monkeypatch):
    from dataclasses import dataclass

    from app.services.ai_categorization import _Response, _Verdict

    @dataclass
    class _FakeResponse:
        parsed: _Response

    class _FakeClient:
        def generate_content(self, *, model, contents, config):
            return _FakeResponse(parsed=_Response(verdicts=verdicts))

    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")
    monkeypatch.setattr("app.services.ai_categorization._client", lambda: _FakeClient())

    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    zorgplus = db.scalar(
        select(Transaction).where(Transaction.counterparty_name.ilike("%Zorgplus%"))
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    rekeningen = db.scalar(select(Category).where(Category.name == "Rekeningen"))
    verdicts = [
        _Verdict(transaction_id=aldi.id, category="Boodschappen", reasoning="Supermarkt"),
        _Verdict(transaction_id=zorgplus.id, category="Rekeningen", reasoning="Zorgpremie"),
    ]

    auth_client.post("/api/ai-suggestions/generate", json={})
    assert len(auth_client.get("/api/ai-suggestions").json()) == 2

    accepted = auth_client.post("/api/ai-suggestions/accept-all").json()
    assert accepted["accepted"] == 2

    assert auth_client.get("/api/ai-suggestions").json() == []  # nothing pending left
    aldi_after = auth_client.get(f"/api/transactions/{aldi.id}").json()["transaction"]
    zorgplus_after = auth_client.get(f"/api/transactions/{zorgplus.id}").json()["transaction"]
    assert aldi_after["category_id"] == boodschappen.id
    assert aldi_after["category_source"] == "ai"
    assert zorgplus_after["category_id"] == rekeningen.id
    assert zorgplus_after["category_source"] == "ai"


def test_transaction_detail_exposes_the_original_source_row(auth_client, db):
    """Useful when a value looks wrong: you can see exactly what the bank sent."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    zorgplus = db.scalar(
        select(Transaction).where(Transaction.counterparty_name.ilike("%Zorgplus%"))
    )
    body = auth_client.get(f"/api/transactions/{zorgplus.id}").json()

    detail = body["transaction"]
    assert detail["amount"] == "-180.25"
    assert detail["creditor_id"] == "NL00ZZZ000000010000"
    assert detail["raw"]["Bedrag"] == "180.25"
    assert detail["raw"]["CreditDebet"] == "D"
    assert body["double_counted"] is False
    assert body["counterpart"] is None


def test_transaction_detail_finds_the_other_side_of_a_transfer(auth_client, db):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("ASN.zip", factories.asn_zip(), "application/zip"))],
    )
    transfer = db.scalar(
        select(Transaction).where(Transaction.source_code == "NGI", Transaction.amount < 0)
    )
    body = auth_client.get(f"/api/transactions/{transfer.id}").json()

    counterpart = body["counterpart"]
    assert counterpart is not None
    assert counterpart["amount"] == "250.00"
    assert counterpart["account_iban"] != body["transaction"]["account_iban"]


def test_a_flagged_transfer_shows_the_spending_it_funded(auth_client, db):
    """ "Telt dubbel" is only useful if you can see what it would double with."""
    transfer_row = [
        "NL43KNAB0000000101",
        "01-02-2026",
        "EUR",
        "D",
        "500.00",
        "NL32KNAB0000000202",
        "J Jansen",
        "01-02-2026",
        "Overboeking",
        "Naar vaste lasten",
        "",
        "",
        "",
        "",
        "REF-T",
        "01-02-2026",
    ]
    bill_row = [
        "NL32KNAB0000000202",
        "05-02-2026",
        "EUR",
        "D",
        "180.25",
        "NL86INGB0000000606",
        "Zorgplus Zorgverzekeraar N.V.",
        "05-02-2026",
        "Periodieke incasso",
        "Zorgpremie",
        "",
        "",
        "",
        "",
        "REF-B",
        "05-02-2026",
    ]
    payload = factories.knab_xlsx([transfer_row, bill_row])
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", payload, "application/vnd.ms-excel"))],
    )
    transfer = db.scalar(select(Transaction).where(Transaction.reference == "REF-T"))
    rekeningen = db.scalar(select(Category).where(Category.name == "Rekeningen"))
    auth_client.patch(f"/api/transactions/{transfer.id}", json={"category_id": rekeningen.id})

    body = auth_client.get(f"/api/transactions/{transfer.id}").json()
    assert body["double_counted"] is True
    covered = body["covered"]
    assert covered["count"] == 1
    assert covered["bank"] == db.get(Account, covered["account_id"]).bank
    assert covered["total"] == "-180.25"
    assert covered["items"][0]["counterparty_name"] == "Zorgplus Zorgverzekeraar N.V."
    # Reported per calendar month, so a bill later in the month is still included.
    assert covered["date_from"] == "2026-02-01"
    assert covered["date_to"] == "2026-02-28"


def test_select_all_returns_the_ids_behind_the_current_filter(auth_client, db):
    """ "Alles selecteren" must follow the filter, not the page you happen to see."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    everything = auth_client.get("/api/transactions/ids").json()
    assert everything["total"] == 3
    assert len(everything["ids"]) == 3
    assert everything["truncated"] is False

    # A filter narrows the selection in exactly the same way as the list does.
    debits = auth_client.get("/api/transactions/ids", params={"direction": "debit"}).json()
    listed = auth_client.get("/api/transactions", params={"direction": "debit"}).json()
    assert debits["total"] == listed["total"] == 2
    assert set(debits["ids"]) == {row["id"] for row in listed["items"]}

    search = auth_client.get("/api/transactions/ids", params={"q": "ALDI"}).json()
    assert search["total"] == 1


def test_select_all_reports_when_it_had_to_stop_early(auth_client):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    capped = auth_client.get("/api/transactions/ids", params={"limit": 2}).json()
    assert len(capped["ids"]) == 2
    assert capped["total"] == 3
    assert capped["truncated"] is True


def test_select_all_ids_are_not_mistaken_for_a_transaction_id(auth_client):
    """/api/transactions/ids must not be routed to /api/transactions/{id}."""
    assert auth_client.get("/api/transactions/ids").status_code == 200


def test_selecting_everything_in_a_filter_and_acting_on_it(auth_client, db):
    """The whole flow: filter, select all matching, apply, and only those change."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))

    # Only the two debits, not the salary.
    selection = auth_client.get("/api/transactions/ids", params={"direction": "debit"}).json()
    assert selection["total"] == 2

    applied = auth_client.post(
        "/api/transactions/bulk-categorise",
        json={"transaction_ids": selection["ids"], "category_id": boodschappen.id},
    )
    assert applied.json()["updated"] == 2

    inbox = auth_client.get("/api/transactions", params={"uncategorised": True}).json()
    assert inbox["total"] == 1
    assert inbox["items"][0]["amount"] == "2750.00"  # the credit was left alone


def test_a_new_category_gets_a_colour_without_asking(auth_client):
    """Leaving the colour empty means automatic, not grey."""
    created = auth_client.post("/api/categories", json={"name": "Huisdieren"}).json()
    assert created["color"] is None
    assert created["effective_color"].startswith("#")

    listed = auth_client.get("/api/categories").json()
    assert len({row["effective_color"] for row in listed}) == len(listed)


def test_choosing_your_own_colour_overrides_the_automatic_one(auth_client):
    created = auth_client.post(
        "/api/categories", json={"name": "Huisdieren", "color": "#ff00aa"}
    ).json()
    assert created["color"] == "#ff00aa"
    assert created["effective_color"] == "#ff00aa"

    # And switching back to automatic works too.
    back = auth_client.patch(f"/api/categories/{created['id']}", json={"color": None}).json()
    assert back["color"] is None
    assert back["effective_color"] != "#ff00aa"


def test_reports_draw_categories_in_the_same_colours_as_the_list(auth_client, db):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("Invoer BANK.csv", factories.sheets_csv(), "text/csv"))],
    )
    by_id = {row["id"]: row["effective_color"] for row in auth_client.get("/api/categories").json()}
    overview = auth_client.get("/api/reports/budget-overview", params={"year": 2024}).json()
    for row in overview["categories"]:
        assert row["color"] == by_id[row["category_id"]]


def test_health_reports_the_build_it_is_running(client):
    """Lets you confirm a deploy actually landed without opening a shell."""
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["version"]  # "dev" locally, the build number in a published image


def test_the_bootstrap_account_can_carry_an_email_for_oidc(db, monkeypatch):
    """Without an email, a server that bootstraps a local admin refuses every OIDC
    login: the provider reports an address, no account carries it, and a user already
    exists - so the identity is rejected as unknown."""
    from app.config import settings
    from app.models import User
    from app.seed import bootstrap_user

    monkeypatch.setattr(settings, "bootstrap_password", "een-lang-wachtwoord")
    monkeypatch.setattr(settings, "bootstrap_email", "Jan@Example.com")

    assert bootstrap_user(db) == settings.bootstrap_username
    db.flush()
    user = db.scalar(select(User).where(User.username == settings.bootstrap_username))
    assert user.email == "jan@example.com"  # normalised, as the OIDC lookup expects


def test_oidc_login_sends_the_exact_configured_redirect_uri(client, monkeypatch):
    """The one fact needed to diagnose an Authentik "redirect_uri mismatch": the app
    must send exactly BASE_URL + the callback path, unmodified by authlib or by
    anything a reverse proxy adds to the incoming request.
    """
    import app.api.auth as auth_module
    from app.config import settings

    monkeypatch.setattr(settings, "oidc_enabled", True)
    monkeypatch.setattr(
        settings, "oidc_issuer", "https://authentik.example.com/application/o/budget-tracker"
    )
    monkeypatch.setattr(settings, "oidc_client_id", "test-client")
    monkeypatch.setattr(settings, "oidc_client_secret", "test-secret")
    # Trailing slash on purpose: settings.base_url should be normalised regardless.
    monkeypatch.setattr(settings, "base_url", "https://budget.example.com/")
    monkeypatch.setattr(auth_module, "_oauth", None)

    async def fake_load_server_metadata(self):
        self.server_metadata.update(
            {
                "_loaded_at": 0,
                "authorization_endpoint": "https://authentik.example.com/application/o/authorize/",
            }
        )
        return self.server_metadata

    monkeypatch.setattr(
        "authlib.integrations.base_client.async_app.AsyncOAuth2Mixin.load_server_metadata",
        fake_load_server_metadata,
    )

    response = client.get("/api/auth/oidc/login", follow_redirects=False)
    assert response.status_code == 302
    location = response.headers["location"]
    sent = urllib.parse.parse_qs(urllib.parse.urlparse(location).query)["redirect_uri"][0]
    assert sent == "https://budget.example.com/api/auth/oidc/callback"

    auth_module._oauth = None  # do not leak the fake client into later tests


def test_backup_export_downloads_a_named_json_file(auth_client, db):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    response = auth_client.get("/api/backup/export")
    assert response.status_code == 200
    assert "attachment" in response.headers["content-disposition"]
    assert ".json" in response.headers["content-disposition"]

    body = response.json()
    assert body["schema_version"] == SCHEMA_VERSION
    assert len(body["tables"]["transactions"]) == 3
    # Money is an exact string here too, never a float.
    assert isinstance(body["tables"]["transactions"][0]["amount"], str)


def test_backup_import_requires_explicit_confirmation(auth_client, db):
    payload = auth_client.get("/api/backup/export").content
    response = auth_client.post(
        "/api/backup/import", files={"file": ("backup.json", payload, "application/json")}
    )
    assert response.status_code == 400
    assert "confirm" in response.json()["detail"].lower()


def test_backup_round_trip_through_the_http_api(auth_client, db):
    """Export, then import that same file back, all through the HTTP endpoints."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    auth_client.patch(f"/api/transactions/{aldi.id}", json={"category_id": boodschappen.id})

    backup = auth_client.get("/api/backup/export").content
    restored = auth_client.post(
        "/api/backup/import",
        files={"file": ("backup.json", backup, "application/json")},
        params={"confirm": "true"},
    )
    assert restored.status_code == 200
    assert restored.json()["restored"]["transactions"] == 3

    # The manual categorisation from before the backup survived the round trip.
    page = auth_client.get("/api/transactions", params={"q": "ALDI"}).json()
    assert page["items"][0]["category_name"] == "Boodschappen"
    assert page["items"][0]["category_source"] == "manual"


def test_backup_import_rejects_a_file_from_a_different_app(auth_client):
    response = auth_client.post(
        "/api/backup/import",
        files={"file": ("backup.json", b'{"hello": "world"}', "application/json")},
        params={"confirm": "true"},
    )
    assert response.status_code == 422


def test_backup_import_rejects_malformed_json(auth_client):
    response = auth_client.post(
        "/api/backup/import",
        files={"file": ("backup.json", b"not json at all", "application/json")},
        params={"confirm": "true"},
    )
    assert response.status_code == 400


def test_import_reports_no_balance_gap_for_a_clean_asn_upload(auth_client):
    """The real ASN sample used throughout this suite is a clean, unbroken chain."""
    response = auth_client.post(
        "/api/imports/upload",
        files=[("files", ("asn.csv", factories.asn_csv(), "text/csv"))],
    )
    assert response.json()["balance_gaps"] == []


def test_import_flags_a_gap_when_a_period_was_never_imported(auth_client):
    """Import a period, skip ahead, import a later period: the missing days between
    them must surface as a balance gap, not silently pass."""
    first_half = factories.ASN_ROWS[:1]  # ends the known chain on 05-06-2026
    later_row = list(factories.ASN_ROWS[1])
    later_row[0] = "20-06-2026"  # a booking far past the last known balance
    later_row[8] = "9999,00"  # a balance that cannot follow from the first row

    part1 = factories.asn_csv(first_half)
    part2 = factories.asn_csv([later_row])
    auth_client.post("/api/imports/upload", files=[("files", ("part1.csv", part1, "text/csv"))])
    response = auth_client.post(
        "/api/imports/upload", files=[("files", ("part2.csv", part2, "text/csv"))]
    )

    gaps = response.json()["balance_gaps"]
    assert len(gaps) == 1
    assert gaps[0]["after_date"] == "2026-06-05"
    assert gaps[0]["before_date"] == "2026-06-20"


def test_a_dry_run_reports_no_balance_gaps(auth_client):
    """Proefdraaien never writes transaction rows (see test_dry_run_reports_without_
    writing in test_import.py), so there is nothing yet for the chain check to run
    against - it only applies to a committed import. This locks that limitation in
    on purpose, rather than leaving it to silently mean "no gap found"."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("part1.csv", factories.asn_csv(factories.ASN_ROWS[:1]), "text/csv"))],
    )
    later_row = list(factories.ASN_ROWS[1])
    later_row[0] = "20-06-2026"
    later_row[8] = "9999,00"

    response = auth_client.post(
        "/api/imports/upload",
        files=[("files", ("part2.csv", factories.asn_csv([later_row]), "text/csv"))],
        params={"dry_run": "true"},
    )
    assert response.json()["balance_gaps"] == []
    assert auth_client.get("/api/transactions", params={"limit": 1}).json()["total"] == 1


def test_accounts_endpoint_exposes_the_current_balance(auth_client):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("asn.csv", factories.asn_csv(), "text/csv"))],
    )
    accounts = auth_client.get("/api/accounts").json()
    asn = next(a for a in accounts if a["bank"] == "ASN")
    assert asn["current_balance"] is not None
    assert asn["balance_as_of"] is not None

    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    accounts = auth_client.get("/api/accounts").json()
    knab = next(a for a in accounts if a["bank"] == "KNAB")
    assert knab["current_balance"] is None
    assert knab["balance_as_of"] is None


def test_an_opening_balance_gives_a_knab_account_a_balance(auth_client, db):
    """KNAB reports no running balance, so it has none until you say what the account
    held to begin with. Then it is that figure plus every transaction since - and the
    API says so, because a counted-up balance is less solid than the bank's own."""

    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    knab = next(a for a in auth_client.get("/api/accounts").json() if a["bank"] == "KNAB")
    assert knab["current_balance"] is None
    assert knab["opening_balance"] is None
    assert knab["balance_is_derived"] is False

    updated = auth_client.patch(f"/api/accounts/{knab['id']}", json={"opening_balance": "1000.00"})
    assert updated.status_code == 200

    knab = next(a for a in auth_client.get("/api/accounts").json() if a["bank"] == "KNAB")
    assert knab["opening_balance"] == "1000.00"
    assert knab["balance_is_derived"] is True
    account_total = sum(
        Decimal(row.amount)
        for row in db.scalars(select(Transaction).where(Transaction.account_id == knab["id"]))
    )
    assert Decimal(knab["current_balance"]) == Decimal("1000.00") + account_total

    # It also earns the account a place in the balance chart, which before had nothing
    # to draw for it.
    history = auth_client.get("/api/reports/balance-history").json()
    assert any(series["account_id"] == knab["id"] for series in history["accounts"])


def test_clearing_an_opening_balance_takes_the_balance_away_again(auth_client):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    knab = next(a for a in auth_client.get("/api/accounts").json() if a["bank"] == "KNAB")
    auth_client.patch(f"/api/accounts/{knab['id']}", json={"opening_balance": "1000.00"})
    auth_client.patch(f"/api/accounts/{knab['id']}", json={"opening_balance": None})

    knab = next(a for a in auth_client.get("/api/accounts").json() if a["bank"] == "KNAB")
    assert knab["opening_balance"] is None
    assert knab["current_balance"] is None


def test_the_per_account_report_carries_the_real_balance_next_to_the_period_total(auth_client):
    """ "net" is a cashflow total for the chosen period, excluding transfers between
    your own accounts - not the same thing as what the account actually holds. A
    "current_balance" alongside it (where the bank reports one) is what avoids that
    confusion."""
    auth_client.post(
        "/api/imports/upload",
        files=[
            ("files", ("asn.csv", factories.asn_csv(), "text/csv")),
            ("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel")),
        ],
    )
    # Explicit period: the default is the current year, and the fixtures sit in 2026.
    comparison = auth_client.get(
        "/api/reports/accounts", params={"date_from": "2026-01-01", "date_to": "2026-12-31"}
    ).json()

    asn = next(a for a in comparison["accounts"] if a["bank"] == "ASN")
    assert asn["current_balance"] is not None
    assert asn["balance_as_of"] is not None

    knab = next(a for a in comparison["accounts"] if a["bank"] == "KNAB")
    assert knab["current_balance"] is None

    asn_bank_row = next(b for b in comparison["banks"] if b["bank"] == "ASN")
    assert asn_bank_row["current_balance"] == asn["current_balance"]
    knab_bank_row = next(b for b in comparison["banks"] if b["bank"] == "KNAB")
    assert knab_bank_row["current_balance"] is None


def test_balance_history_endpoint_defaults_to_accounts_with_balance_data(auth_client):
    """No account_ids given: only ASN (which reports a balance) should appear, KNAB
    should not, without the caller having to know which banks report what."""
    auth_client.post(
        "/api/imports/upload",
        files=[
            ("files", ("asn.csv", factories.asn_csv(), "text/csv")),
            ("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel")),
        ],
    )
    response = auth_client.get("/api/reports/balance-history")
    assert response.status_code == 200
    body = response.json()
    assert len(body["accounts"]) == 1
    assert body["accounts"][0]["account_name"].startswith("ASN")
    # The bank rides along so the chart can say "ASN · <naam>" like the rest of the app.
    assert body["accounts"][0]["bank"] == "ASN"
    assert len(body["total"]) > 0
    # Money is an exact string here too.
    assert isinstance(body["accounts"][0]["points"][0]["balance"], str)


def test_export_csv_is_not_mistaken_for_a_transaction_id(auth_client):
    """/api/transactions/export.csv must not be routed to /api/transactions/{id}."""
    assert auth_client.get("/api/transactions/export.csv").status_code == 200


def test_export_csv_contains_the_filtered_rows_with_dutch_formatting(auth_client, db):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    auth_client.patch(f"/api/transactions/{aldi.id}", json={"category_id": boodschappen.id})

    response = auth_client.get("/api/transactions/export.csv", params={"q": "ALDI"})
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert "attachment" in response.headers["content-disposition"]

    text = response.content.decode("utf-8-sig")  # BOM stripped like Excel would
    lines = text.strip("\r\n").split("\r\n")
    assert lines[0].startswith("Datum;Rekening;IBAN;Bedrag")
    assert len(lines) == 2  # header + the one ALDI row
    fields = lines[1].split(";")
    assert fields[3] == "-52,47"  # comma decimal, matching the semicolon delimiter
    assert fields[8] == "Boodschappen"


def test_export_csv_respects_the_full_filter_not_just_search(auth_client):
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    response = auth_client.get("/api/transactions/export.csv", params={"direction": "credit"})
    text = response.content.decode("utf-8-sig")
    lines = text.strip("\r\n").split("\r\n")
    assert len(lines) == 2  # header + the one salary credit
    assert "2750,00" in lines[1]


def test_ai_suggestions_status_reports_configuration_and_pending_work(auth_client, monkeypatch):
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", False)
    off = auth_client.get("/api/ai-suggestions/status").json()
    assert off["configured"] is False

    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    on = auth_client.get("/api/ai-suggestions/status").json()
    assert on["configured"] is True
    assert on["uncategorised_count"] == 3  # nothing categorised yet by this import
    assert on["generations_last_30_days"] == 0  # nothing generated at all yet


def test_generate_is_refused_when_not_configured(auth_client, monkeypatch):
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", False)
    response = auth_client.post("/api/ai-suggestions/generate", json={})
    assert response.status_code == 400


def test_generate_then_accept_categorises_the_transaction_as_ai_sourced(
    auth_client, db, monkeypatch
):
    from dataclasses import dataclass

    from app.services.ai_categorization import _Response, _Verdict

    @dataclass
    class _FakeResponse:
        parsed: _Response

    class _FakeClient:
        def generate_content(self, *, model, contents, config):
            return _FakeResponse(parsed=_Response(verdicts=verdicts))

    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")
    monkeypatch.setattr("app.services.ai_categorization._client", lambda: _FakeClient())

    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    verdicts = [
        _Verdict(
            transaction_id=aldi.id, category="Boodschappen", reasoning="Supermarkt", confidence=0.9
        )
    ]

    generated = auth_client.post("/api/ai-suggestions/generate", json={})
    assert generated.status_code == 200
    body = generated.json()
    assert body["created"] == 1
    assert body["suggestions"][0]["category_name"] == "Boodschappen"
    assert body["suggestions"][0]["confidence"] == 0.9

    pending = auth_client.get("/api/ai-suggestions").json()
    assert len(pending) == 1
    suggestion_id = pending[0]["id"]

    accepted = auth_client.post(f"/api/ai-suggestions/{suggestion_id}/accept").json()
    assert accepted["status"] == "accepted"

    updated = auth_client.get(f"/api/transactions/{aldi.id}").json()["transaction"]
    assert updated["category_id"] == boodschappen.id
    assert updated["category_source"] == "ai"


def test_generate_respects_a_configured_confidence_threshold(auth_client, db, monkeypatch):
    from dataclasses import dataclass

    from app.services.ai_categorization import _Response, _Verdict

    @dataclass
    class _FakeResponse:
        parsed: _Response

    class _FakeClient:
        def generate_content(self, *, model, contents, config):
            return _FakeResponse(parsed=_Response(verdicts=verdicts))

    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")
    monkeypatch.setattr("app.services.ai_categorization._client", lambda: _FakeClient())

    auth_client.patch("/api/ai-suggestions/settings", json={"confidence_threshold": 0.8})
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    verdicts = [
        _Verdict(
            transaction_id=aldi.id, category="Boodschappen", reasoning="niet zeker", confidence=0.5
        )
    ]

    generated = auth_client.post("/api/ai-suggestions/generate", json={}).json()
    assert generated["created"] == 0  # below the 0.8 bar the settings call just set

    assert (
        auth_client.get(f"/api/transactions/{aldi.id}").json()["transaction"]["category_id"] is None
    )


def test_rejecting_a_suggestion_leaves_the_transaction_untouched(auth_client, db, monkeypatch):
    from dataclasses import dataclass

    from app.services.ai_categorization import _Response, _Verdict

    @dataclass
    class _FakeResponse:
        parsed: _Response

    class _FakeClient:
        def generate_content(self, *, model, contents, config):
            return _FakeResponse(parsed=_Response(verdicts=verdicts))

    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")
    monkeypatch.setattr("app.services.ai_categorization._client", lambda: _FakeClient())

    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    verdicts = [_Verdict(transaction_id=aldi.id, category="Boodschappen", reasoning="Supermarkt")]

    auth_client.post("/api/ai-suggestions/generate", json={})
    suggestion_id = auth_client.get("/api/ai-suggestions").json()[0]["id"]

    rejected = auth_client.post(f"/api/ai-suggestions/{suggestion_id}/reject").json()
    assert rejected["status"] == "rejected"

    untouched = auth_client.get(f"/api/transactions/{aldi.id}").json()["transaction"]
    assert untouched["category_id"] is None
    assert untouched["category_source"] == "none"


def test_recategorise_does_not_overwrite_an_accepted_ai_suggestion(auth_client, db):
    """Accepting an AI suggestion is a human decision - re-running the rule set over
    everything must leave it alone, exactly like a manual choice."""
    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    boodschappen = db.scalar(select(Category).where(Category.name == "Boodschappen"))
    vakantie = db.scalar(select(Category).where(Category.name == "Vakantie"))
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    aldi.category_id = vakantie.id
    aldi.category_source = "ai"
    db.flush()

    auth_client.post(
        "/api/rules", json={"name": "ALDI", "category_id": boodschappen.id, "pattern": "ALDI"}
    )
    response = auth_client.post("/api/rules/recategorise", params={"only_uncategorised": False})
    assert response.status_code == 200

    untouched = auth_client.get(f"/api/transactions/{aldi.id}").json()["transaction"]
    assert untouched["category_id"] == vakantie.id
    assert untouched["category_source"] == "ai"


def test_generate_for_a_selection_includes_an_internal_transfer(auth_client, db, monkeypatch):
    """The unscoped run skips internal transfers; picking one by hand overrides that."""
    from dataclasses import dataclass

    from app.services.ai_categorization import _Response, _Verdict

    @dataclass
    class _FakeResponse:
        parsed: _Response

    class _FakeClient:
        def generate_content(self, *, model, contents, config):
            return _FakeResponse(parsed=_Response(verdicts=verdicts))

    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_enabled", True)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_api_key", "test-key")
    monkeypatch.setattr("app.services.ai_categorization._client", lambda: _FakeClient())

    auth_client.post(
        "/api/imports/upload",
        files=[("files", ("knab.xls", factories.knab_xlsx(), "application/vnd.ms-excel"))],
    )
    aldi = db.scalar(select(Transaction).where(Transaction.description.ilike("%ALDI%")))
    aldi.is_internal_transfer = True
    db.flush()

    before = auth_client.get("/api/ai-suggestions/status").json()
    assert before["uncategorised_count"] < 3  # the internal transfer is excluded

    verdicts = [_Verdict(transaction_id=aldi.id, category="Boodschappen", reasoning="handmatig")]
    generated = auth_client.post(
        "/api/ai-suggestions/generate", json={"transaction_ids": [aldi.id]}
    ).json()
    assert generated["created"] == 1
    assert generated["suggestions"][0]["transaction_id"] == aldi.id


def test_ai_settings_default_to_the_env_configuration(auth_client, monkeypatch):
    monkeypatch.setattr("app.services.ai_categorization.settings.ai_categorization_batch_size", 40)
    monkeypatch.setattr("app.services.ai_categorization.settings.gemini_model", "gemini-2.0-flash")

    body = auth_client.get("/api/ai-suggestions/settings").json()
    assert body["batch_size"] == 40
    assert body["model"] == "gemini-2.0-flash"
    assert body["default_batch_size"] == 40
    assert body["default_model"] == "gemini-2.0-flash"


def test_ai_settings_can_be_overridden_without_a_redeploy(auth_client):
    updated = auth_client.patch(
        "/api/ai-suggestions/settings",
        json={
            "batch_size": 5,
            "model": "gemini-custom",
            "excluded_categories": "Sparen",
            "confidence_threshold": 0.6,
        },
    ).json()
    assert updated["batch_size"] == 5
    assert updated["model"] == "gemini-custom"
    assert updated["excluded_categories"] == "Sparen"
    assert updated["confidence_threshold"] == 0.6

    # Persists: a fresh GET (a different "request") sees the same override.
    fetched = auth_client.get("/api/ai-suggestions/settings").json()
    assert fetched == updated


def test_ai_settings_rejects_an_out_of_range_confidence_threshold(auth_client):
    response = auth_client.patch("/api/ai-suggestions/settings", json={"confidence_threshold": 1.5})
    assert response.status_code == 422


def test_ai_settings_partial_update_leaves_other_fields_alone(auth_client):
    auth_client.patch("/api/ai-suggestions/settings", json={"batch_size": 5})
    after = auth_client.patch(
        "/api/ai-suggestions/settings", json={"model": "gemini-custom"}
    ).json()

    assert after["batch_size"] == 5  # untouched by the second call
    assert after["model"] == "gemini-custom"


def test_ai_settings_empty_value_resets_to_the_default(auth_client):
    auth_client.patch("/api/ai-suggestions/settings", json={"model": "gemini-custom"})
    reset = auth_client.patch("/api/ai-suggestions/settings", json={"model": ""}).json()

    assert reset["model"] == reset["default_model"]


def test_ai_settings_rejects_a_non_positive_batch_size(auth_client):
    response = auth_client.patch("/api/ai-suggestions/settings", json={"batch_size": 0})
    assert response.status_code == 422
