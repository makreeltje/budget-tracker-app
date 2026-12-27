"""ics pdf source type

Revision ID: d9e77b45c96a
Revises: 0eaf228fdd2f
Create Date: 2026-09-26 03:00:00.000000
"""

from __future__ import annotations

from alembic import op

revision = "d9e77b45c96a"
down_revision = "0eaf228fdd2f"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Same reasoning as the "ai" category_source value: cannot check-then-add in one
    # step, and the new value cannot be used in the same transaction it is added in -
    # fine here since this migration only adds it, nothing writes 'ics_pdf' rows yet.
    op.execute("ALTER TYPE source_type ADD VALUE IF NOT EXISTS 'ics_pdf'")


def downgrade() -> None:
    # Postgres cannot drop a single enum value. Harmless: nothing downgrades into a
    # state that still writes it.
    pass
