"""Whole-database export/import: a round trip must be lossless and the database must
stay usable afterwards (sequences correct, seeding never re-runs)."""

import datetime as dt
from decimal import Decimal

from sqlalchemy import func, select

from app.models import (
    Account,
    AiSuggestion,
    AppState,
    Budget,
    Category,
    CategoryRule,
    CategorySource,
    Direction,
    ImportBatch,
    ImportStatus,
    MatchField,
    MatchType,
    RecurringSeries,
    RuleSuggestion,
    SourceType,
    SuggestionStatus,
    Transaction,
)
from app.seed import SEEDED_MARKER, seed_categories
from app.services.backup import BackupFormatError, export_data, import_data


def _build_dataset(db) -> None:
    """One row in every table, touching every column type the serializer must handle:
    Decimal, date, datetime, enum, JSONB, and nullable foreign keys."""
    account = Account(iban="NL43KNAB0000000101", bank="KNAB", name="Betaalrekening")
    db.add(account)
    db.flush()

    category = Category(
        name="Boodschappen",
        kind="expense",
        color="#2f9e44",
        default_monthly_budget=Decimal("400.00"),
    )
    db.add(category)
    db.flush()

    batch = ImportBatch(
        filename="knab.xls",
        source_type=SourceType.knab_xls,
        status=ImportStatus.completed,
        rows_total=1,
        rows_imported=1,
        finished_at=dt.datetime(2026, 1, 1, 12, 0, tzinfo=dt.UTC),
    )
    db.add(batch)
    db.flush()

    rule = CategoryRule(
        name="ALDI -> Boodschappen",
        category_id=category.id,
        match_field=MatchField.any_text,
        match_type=MatchType.contains,
        pattern="aldi",
        direction=Direction.debit,
        priority=150,
    )
    db.add(rule)
    db.flush()

    transaction = Transaction(
        account_id=account.id,
        booking_date=dt.date(2026, 1, 5),
        value_date=dt.date(2026, 1, 5),
        amount=Decimal("-61.30"),
        currency="EUR",
        balance_before=Decimal("1000.00"),
        counterparty_name="ALDI 1234 AMSTERDAM",
        description="ALDI 1234 AMSTERDAM",
        payment_kind="pin",
        category_id=category.id,
        category_source=CategorySource.rule,
        applied_rule_id=rule.id,
        source_type=SourceType.knab_xls,
        import_batch_id=batch.id,
        dedup_hash="hash-1",
        dedup_weak="weak-1",
        raw={"Omschrijving": "ALDI 1234 AMSTERDAM", "Bedrag": "61.30"},
    )
    db.add(transaction)
    db.flush()

    db.add(
        AiSuggestion(
            transaction_id=transaction.id,
            category_id=category.id,
            reasoning="Supermarkt",
            confidence=Decimal("0.9100"),
            model="gemini-test",
            status=SuggestionStatus.pending,
        )
    )
    db.add(
        RuleSuggestion(
            match_field=MatchField.description,
            match_type=MatchType.startswith,
            pattern="aldi",
            category_id=category.id,
            occurrences=5,
            purity=Decimal("0.9000"),
            status=SuggestionStatus.pending,
        )
    )
    db.add(
        RecurringSeries(
            series_key="key-1",
            match_key="naam:aldi",
            label="ALDI",
            account_id=account.id,
            category_id=category.id,
            occurrences=6,
            average_amount=Decimal("61.30"),
            min_amount=Decimal("50.00"),
            max_amount=Decimal("70.00"),
            median_interval_days=7,
            cadence="wekelijks",
            direction="debit",
            confidence=Decimal("0.9500"),
            first_seen=dt.date(2025, 1, 1),
            last_seen=dt.date(2026, 1, 5),
            next_expected=dt.date(2026, 1, 12),
        )
    )
    db.add(
        Budget(category_id=category.id, year=2026, month=1, amount=Decimal("400.00"), note="test")
    )
    db.flush()


def _row_counts(db) -> dict[str, int]:
    return {
        "categories": db.scalar(select(func.count(Category.id))),
        "accounts": db.scalar(select(func.count(Account.id))),
        "import_batches": db.scalar(select(func.count(ImportBatch.id))),
        "category_rules": db.scalar(select(func.count(CategoryRule.id))),
        "transactions": db.scalar(select(func.count(Transaction.id))),
        "ai_suggestions": db.scalar(select(func.count(AiSuggestion.id))),
        "rule_suggestions": db.scalar(select(func.count(RuleSuggestion.id))),
        "recurring_series": db.scalar(select(func.count(RecurringSeries.id))),
        "budgets": db.scalar(select(func.count(Budget.id))),
    }


def test_a_round_trip_preserves_every_row_and_cross_reference(db):
    _build_dataset(db)
    before = _row_counts(db)
    assert all(count == 1 for count in before.values())

    payload = export_data(db, "v1")
    counts = import_data(db, payload)
    db.flush()

    assert counts == before
    assert _row_counts(db) == before

    transaction = db.scalar(select(Transaction))
    category = db.scalar(select(Category))
    rule = db.scalar(select(CategoryRule))
    batch = db.scalar(select(ImportBatch))

    # Foreign keys still resolve to the same logical rows, not just the same ids.
    assert transaction.category_id == category.id
    assert transaction.applied_rule_id == rule.id
    assert transaction.import_batch_id == batch.id
    assert category.name == "Boodschappen"

    # Every column type round-trips exactly, not just approximately.
    assert transaction.amount == Decimal("-61.30")
    assert transaction.booking_date == dt.date(2026, 1, 5)
    assert transaction.category_source is CategorySource.rule
    assert transaction.raw == {"Omschrijving": "ALDI 1234 AMSTERDAM", "Bedrag": "61.30"}
    assert batch.finished_at == dt.datetime(2026, 1, 1, 12, 0, tzinfo=dt.UTC)
    assert rule.direction is Direction.debit


def test_an_opening_balance_survives_a_backup_round_trip(db):
    """The opening balance is typed in by hand and cannot be recovered from any bank
    export, so losing it on a restore would mean losing it for good."""
    _build_dataset(db)
    account = db.scalar(select(Account))
    account.opening_balance = Decimal("640.15")
    db.flush()

    import_data(db, export_data(db, "v1"))
    db.flush()

    assert db.scalar(select(Account)).opening_balance == Decimal("640.15")


def test_ids_are_preserved_and_sequences_do_not_collide_afterwards(db):
    _build_dataset(db)
    original_id = db.scalar(select(Transaction.id))

    payload = export_data(db, "v1")
    import_data(db, payload)
    db.flush()

    restored = db.scalar(select(Transaction))
    assert restored.id == original_id  # not renumbered

    # The sequence must continue past the restored id, not collide with it.
    account = db.scalar(select(Account))
    fresh = Transaction(
        account_id=account.id,
        booking_date=dt.date(2026, 2, 1),
        amount=Decimal("-1.00"),
        source_type=SourceType.manual,
        dedup_hash="hash-2",
        dedup_weak="weak-2",
    )
    db.add(fresh)
    db.flush()
    assert fresh.id != original_id
    assert fresh.id > original_id


def test_import_replaces_rather_than_merges(db):
    """A restore is a full replace: whatever the target already held before the
    import must be gone afterwards, not merged with the backup's contents."""
    _build_dataset(db)
    payload = export_data(db, "v1")  # the backup: only "Boodschappen"

    # Simulate a target install that already has unrelated data before the restore -
    # this must not survive the import.
    db.add(Category(name="Bestond al lokaal", kind="expense"))
    db.flush()

    import_data(db, payload)
    db.flush()
    names = {row.name for row in db.scalars(select(Category))}
    assert names == {"Boodschappen"}


def test_a_backup_marks_the_database_as_already_seeded(db):
    """Restoring into a fresh database must not let the default categories reappear
    on the next boot - the whole point of a restore is your own category list."""
    _build_dataset(db)
    payload = export_data(db, "v1")
    import_data(db, payload)
    db.flush()

    assert db.get(AppState, SEEDED_MARKER) is not None
    created = seed_categories(db)
    assert created == []
    names = {row.name for row in db.scalars(select(Category))}
    assert names == {"Boodschappen"}  # the 21 defaults were not added back


def test_a_wrong_schema_version_is_rejected_without_touching_the_database(db):
    _build_dataset(db)
    before = _row_counts(db)

    payload = export_data(db, "v1")
    payload["schema_version"] = 99
    try:
        import_data(db, payload)
        raise AssertionError("expected BackupFormatError")
    except BackupFormatError:
        pass
    # No db.rollback() here: validation raises before any SQL runs, so there is
    # nothing to undo - and a session-level rollback would also discard the dataset
    # built at the top of this test, defeating the comparison below.
    assert _row_counts(db) == before


def test_a_file_missing_tables_is_rejected(db):
    payload = export_data(db, "v1")
    del payload["tables"]["budgets"]
    try:
        import_data(db, payload)
        raise AssertionError("expected BackupFormatError")
    except BackupFormatError as exc:
        assert "budgets" in str(exc)


def test_open_ai_proposals_survive_a_round_trip(db):
    """They did not, before schema version 2.

    ``ai_suggestions`` was absent from the export, and because its ``transaction_id`` is
    ON DELETE CASCADE the restore's TRUNCATE of ``transactions`` wiped it as well. So
    restoring a backup silently threw away every open AI proposal - which is exactly
    what happened when a live backup was loaded into dev.
    """
    _build_dataset(db)
    before = db.scalar(select(AiSuggestion))
    assert before is not None

    import_data(db, export_data(db, "v1"))
    db.flush()

    after = db.scalar(select(AiSuggestion))
    assert after is not None
    assert after.transaction_id == db.scalar(select(Transaction)).id
    assert after.category_id == db.scalar(select(Category)).id
    assert after.confidence == Decimal("0.9100")
    assert after.model == "gemini-test"
    assert after.status is SuggestionStatus.pending


def test_a_version_1_backup_still_restores_without_that_table(db):
    """Backups written before schema version 2 have no ai_suggestions key at all. That
    is an older file, not a damaged one, so it restores with that table empty."""
    _build_dataset(db)
    payload = export_data(db, "v1")
    payload["schema_version"] = 1
    del payload["tables"]["ai_suggestions"]

    counts = import_data(db, payload)
    db.flush()

    assert counts["ai_suggestions"] == 0
    assert db.scalar(select(func.count(Transaction.id))) == 1
    assert db.scalar(select(func.count(AiSuggestion.id))) == 0
