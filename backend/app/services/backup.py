"""Whole-database backup and restore.

Separate from bank-statement importing (``app/services/import_service.py``): that
reads external files and reconciles them against what is already there; this reads a
snapshot this same app produced and replaces everything with it. The two share no
code on purpose - conflating them would make both harder to reason about.

Scope is deliberately every *financial* table and nothing about the installation
itself: no ``users`` (a restore must not hand your local login, or a production OIDC
identity, to whichever machine you import into) and no ``app_state`` (installation
bookkeeping, not data - handled separately below so the "seed once" marker survives
a restore into an empty database).
"""

from __future__ import annotations

import datetime as dt
import enum
from decimal import Decimal
from typing import Any

from sqlalchemy import Enum as SAEnum
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import (
    Account,
    AiSuggestion,
    AppState,
    Budget,
    Category,
    CategoryRule,
    ImportBatch,
    RecurringSeries,
    RuleSuggestion,
    Transaction,
)
from app.seed import SEEDED_MARKER

SCHEMA_VERSION = 2

# Version 1 backups are still restorable; see OPTIONAL_TABLES.
SUPPORTED_SCHEMA_VERSIONS = (1, 2)

# Insertion order: every model after the first satisfies its foreign keys from models
# already inserted. TRUNCATE handles the reverse order itself via CASCADE, so this
# order only matters for restoring.
EXPORT_MODELS: list[type] = [
    Category,
    Account,
    ImportBatch,
    CategoryRule,
    Transaction,
    AiSuggestion,
    RuleSuggestion,
    RecurringSeries,
    Budget,
]

# Tables that arrived after schema version 1. A backup written by an older build has no
# key for them at all, which is not a damaged file - it restores with that table empty.
# Anything here must therefore be safe to restore as zero rows.
#
# ai_suggestions was missing from version 1 entirely, and because its transaction_id is
# ON DELETE CASCADE the restore's TRUNCATE wiped it and nothing put it back: restoring a
# backup silently threw away every open AI proposal.
OPTIONAL_TABLES: frozenset[str] = frozenset({AiSuggestion.__tablename__})


def _serialize_value(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, dt.datetime | dt.date):
        return value.isoformat()
    if isinstance(value, enum.Enum):
        return value.value
    return value


def _deserialize_value(value: Any, column) -> Any:
    if value is None:
        return None
    col_type = column.type
    if isinstance(col_type, SAEnum) and col_type.enum_class is not None:
        return col_type.enum_class(value)
    type_name = col_type.__class__.__name__
    if "Numeric" in type_name:
        return Decimal(value)
    if "DateTime" in type_name:
        return dt.datetime.fromisoformat(value)
    if "Date" in type_name:
        return dt.date.fromisoformat(value)
    return value


def export_data(db: Session, app_version: str) -> dict:
    """Every row of every financial table, as JSON-safe plain data."""
    tables: dict[str, list[dict]] = {}
    for model in EXPORT_MODELS:
        columns = list(model.__table__.columns)
        rows = list(db.scalars(select(model).order_by(model.id)))
        tables[model.__tablename__] = [
            {column.name: _serialize_value(getattr(row, column.key)) for column in columns}
            for row in rows
        ]
    return {
        "schema_version": SCHEMA_VERSION,
        "app_version": app_version,
        "exported_at": dt.datetime.now(dt.UTC).isoformat(),
        "tables": tables,
    }


class BackupFormatError(ValueError):
    """The uploaded file is not a backup this version of the app can restore."""


def _validate(payload: dict) -> None:
    if not isinstance(payload, dict) or "tables" not in payload:
        raise BackupFormatError("Dit is geen back-upbestand van Budget Tracker")
    if payload.get("schema_version") not in SUPPORTED_SCHEMA_VERSIONS:
        raise BackupFormatError(
            f"Back-up heeft versie {payload.get('schema_version')!r}, "
            f"deze app leest versie {' en '.join(str(v) for v in SUPPORTED_SCHEMA_VERSIONS)}"
        )
    missing = [
        model.__tablename__
        for model in EXPORT_MODELS
        if model.__tablename__ not in payload["tables"]
        and model.__tablename__ not in OPTIONAL_TABLES
    ]
    if missing:
        raise BackupFormatError(
            "Back-up mist tabellen: "
            + ", ".join(missing)
            + " - bestand is onvolledig of beschadigd"
        )


def import_data(db: Session, payload: dict) -> dict[str, int]:
    """Replace every financial table with the contents of ``payload``.

    Runs in one transaction: either everything is replaced, or (on any error) nothing
    is, so a malformed backup can never leave the database half-restored.
    """
    _validate(payload)

    # Defensive, not just for this session: if anything about these tables was loaded
    # earlier in the session, SQLAlchemy's identity map would otherwise still hold it
    # after the TRUNCATE below, and inserting a restored row with the same id would
    # warn about (and silently paper over) a stale-object conflict.
    db.expire_all()

    table_names = [model.__tablename__ for model in EXPORT_MODELS]
    db.execute(text(f"TRUNCATE TABLE {', '.join(table_names)} RESTART IDENTITY CASCADE"))

    counts: dict[str, int] = {}
    for model in EXPORT_MODELS:
        columns = {column.name: column for column in model.__table__.columns}
        rows = payload["tables"].get(model.__tablename__, [])
        for raw_row in rows:
            values = {
                name: _deserialize_value(raw_row.get(name), column)
                for name, column in columns.items()
            }
            db.add(model(**values))
        db.flush()

        max_id = max((row["id"] for row in rows), default=0)
        if max_id:
            db.execute(
                text("SELECT setval(pg_get_serial_sequence(:table, 'id'), :max_id)"),
                {"table": model.__tablename__, "max_id": max_id},
            )
        counts[model.__tablename__] = len(rows)

    # A restore into a database that never booted the app yet would otherwise seed
    # the default categories back in on next startup - exactly the bug a "seed once"
    # marker exists to prevent. A restore counts as "already seeded".
    existing = db.get(AppState, SEEDED_MARKER)
    if existing is None:
        db.add(AppState(key=SEEDED_MARKER, value="restored"))
    db.flush()

    return counts
