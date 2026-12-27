from __future__ import annotations

import datetime as dt
import enum
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


class SourceType(enum.StrEnum):
    knab_xls = "knab_xls"
    asn_csv = "asn_csv"
    sheets_invoer_bank = "sheets_invoer_bank"
    ics_pdf = "ics_pdf"
    manual = "manual"


class CategorySource(enum.StrEnum):
    none = "none"
    rule = "rule"
    manual = "manual"
    migrated = "migrated"
    # Accepted from an AI suggestion. Kept distinct from "manual" so an unreliable
    # model can be audited or bulk-reverted later without touching real manual work.
    ai = "ai"


class MatchField(enum.StrEnum):
    description = "description"
    counterparty_name = "counterparty_name"
    counterparty_iban = "counterparty_iban"
    payment_method = "payment_method"
    any_text = "any_text"


class MatchType(enum.StrEnum):
    contains = "contains"
    equals = "equals"
    startswith = "startswith"
    regex = "regex"


class Direction(enum.StrEnum):
    debit = "debit"  # money out (amount < 0)
    credit = "credit"  # money in (amount > 0)
    both = "both"


class SuggestionStatus(enum.StrEnum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"


class ImportStatus(enum.StrEnum):
    running = "running"
    completed = "completed"
    failed = "failed"


# --------------------------------------------------------------------------------------
# Application state
# --------------------------------------------------------------------------------------
class AppState(Base):
    """One-off flags about the installation itself.

    Needed because some work must happen exactly once and cannot be inferred from the
    data afterwards: seeding the starting categories looks identical to a user having
    deleted them, and re-running it would resurrect what you threw away.
    """

    __tablename__ = "app_state"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(String(255), default="")
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# --------------------------------------------------------------------------------------
# Auth
# --------------------------------------------------------------------------------------
class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(120), unique=True)
    email: Mapped[str | None] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    oidc_subject: Mapped[str | None] = mapped_column(String(255), unique=True)
    display_name: Mapped[str | None] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_login_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))


# --------------------------------------------------------------------------------------
# Accounts
# --------------------------------------------------------------------------------------
class Account(Base):
    """One bank account, identified by IBAN. Grouped per bank so totals can be shown
    both per account and combined."""

    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    iban: Mapped[str] = mapped_column(String(34), unique=True, index=True)
    bank: Mapped[str] = mapped_column(String(40), index=True)  # KNAB / ASN / ...
    name: Mapped[str] = mapped_column(String(120))
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Optional: exclude a savings/investment account from expense reporting.
    include_in_budget: Mapped[bool] = mapped_column(Boolean, default=True)
    # Marks this as a pot you save into. Its transactions then feed only the "Sparen"
    # line: money arriving is saving, money leaving is saving less that month. They stay
    # out of income and expenses, because moving money between your own accounts is
    # neither. See services/reports.py for how that is applied.
    is_savings: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    # What the account held right before its earliest imported transaction. Only needed
    # for banks that do not report a running balance per transaction (KNAB); for ASN the
    # balance comes from the export itself and this stays empty. Set it and a balance
    # history can be derived by adding up the transactions from there.
    opening_balance: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    transactions: Mapped[list[Transaction]] = relationship(back_populates="account")


# --------------------------------------------------------------------------------------
# Categories & budgets
# --------------------------------------------------------------------------------------
class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    kind: Mapped[str] = mapped_column(String(20), default="expense")  # expense/income/transfer
    color: Mapped[str | None] = mapped_column(String(9))
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    # Fallback budget used for months without an explicit Budget row.
    default_monthly_budget: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    budgets: Mapped[list[Budget]] = relationship(
        back_populates="category", cascade="all, delete-orphan"
    )


class Budget(Base):
    """Budgeted amount for one category in one calendar month."""

    __tablename__ = "budgets"
    __table_args__ = (
        UniqueConstraint("category_id", "year", "month", name="uq_budget_category_period"),
        CheckConstraint("month BETWEEN 1 AND 12", name="ck_budget_month"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"))
    year: Mapped[int] = mapped_column(Integer)
    month: Mapped[int] = mapped_column(Integer)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    note: Mapped[str | None] = mapped_column(Text)

    category: Mapped[Category] = relationship(back_populates="budgets")


# --------------------------------------------------------------------------------------
# Import batches
# --------------------------------------------------------------------------------------
class ImportBatch(Base):
    __tablename__ = "import_batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    filename: Mapped[str] = mapped_column(String(500))
    source_type: Mapped[SourceType] = mapped_column(Enum(SourceType, name="source_type"))
    status: Mapped[ImportStatus] = mapped_column(
        Enum(ImportStatus, name="import_status"), default=ImportStatus.running
    )
    rows_total: Mapped[int] = mapped_column(Integer, default=0)
    rows_imported: Mapped[int] = mapped_column(Integer, default=0)
    rows_duplicate: Mapped[int] = mapped_column(Integer, default=0)
    rows_failed: Mapped[int] = mapped_column(Integer, default=0)
    rows_auto_categorised: Mapped[int] = mapped_column(Integer, default=0)
    error: Mapped[str | None] = mapped_column(Text)
    details: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))


# --------------------------------------------------------------------------------------
# Transactions
# --------------------------------------------------------------------------------------
class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        UniqueConstraint("account_id", "dedup_hash", name="uq_transaction_dedup"),
        Index("ix_transactions_booking_date", "booking_date"),
        Index("ix_transactions_category_date", "category_id", "booking_date"),
        Index("ix_transactions_counterparty_name", "counterparty_name"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"))

    booking_date: Mapped[dt.date] = mapped_column(Date)
    value_date: Mapped[dt.date | None] = mapped_column(Date)
    # Single internal representation: signed decimal, expenses negative.
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    # ASN reports the balance *before* the booking; KNAB reports no balance at all.
    balance_before: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))

    counterparty_iban: Mapped[str | None] = mapped_column(String(34))
    counterparty_name: Mapped[str | None] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, default="")
    # Raw "Betaalwijze" (KNAB) or "Type" (ASN); free text, never assumed to be a closed set.
    payment_method: Mapped[str | None] = mapped_column(String(120))
    # Normalised bucket derived from payment_method; "overig" for unknown values.
    payment_kind: Mapped[str | None] = mapped_column(String(40))

    mandate_id: Mapped[str | None] = mapped_column(String(120))
    creditor_id: Mapped[str | None] = mapped_column(String(120))
    reference: Mapped[str | None] = mapped_column(String(255))
    statement_number: Mapped[str | None] = mapped_column(String(40))

    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL")
    )
    category_source: Mapped[CategorySource] = mapped_column(
        Enum(CategorySource, name="category_source"), default=CategorySource.none
    )
    applied_rule_id: Mapped[int | None] = mapped_column(
        ForeignKey("category_rules.id", ondelete="SET NULL")
    )
    # Transfer between two of my own accounts: excluded from spend reporting by default.
    is_internal_transfer: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[str | None] = mapped_column(Text)

    source_type: Mapped[SourceType] = mapped_column(Enum(SourceType, name="source_type"))
    source_code: Mapped[str | None] = mapped_column(String(40))  # ASN "Type", e.g. BEA/EIC
    import_batch_id: Mapped[int | None] = mapped_column(
        ForeignKey("import_batches.id", ondelete="SET NULL")
    )
    # Strong key: account + date + amount + counterparty + description + duplicate ordinal.
    dedup_hash: Mapped[str] = mapped_column(String(64), index=True)
    # Weak key: same minus the description, to catch the same booking arriving from
    # another source (Sheets migration vs. bank export) where wording differs.
    dedup_weak: Mapped[str] = mapped_column(String(64), index=True)
    raw: Mapped[dict | None] = mapped_column(JSONB)

    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    account: Mapped[Account] = relationship(back_populates="transactions")
    category: Mapped[Category | None] = relationship()


# --------------------------------------------------------------------------------------
# Categorisation rules
# --------------------------------------------------------------------------------------
class CategoryRule(Base):
    __tablename__ = "category_rules"
    __table_args__ = (Index("ix_rules_active_priority", "is_active", "priority"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"))
    match_field: Mapped[MatchField] = mapped_column(
        Enum(MatchField, name="match_field"), default=MatchField.any_text
    )
    match_type: Mapped[MatchType] = mapped_column(
        Enum(MatchType, name="match_type"), default=MatchType.contains
    )
    pattern: Mapped[str] = mapped_column(String(500))
    # Optional narrowing conditions.
    direction: Mapped[Direction] = mapped_column(
        Enum(Direction, name="direction"), default=Direction.both
    )
    account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"))
    amount_min: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    amount_max: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))

    priority: Mapped[int] = mapped_column(Integer, default=100)  # higher wins
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    origin: Mapped[str] = mapped_column(String(20), default="manual")  # manual/derived
    times_applied: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    category: Mapped[Category] = relationship()


class AiSuggestion(Base):
    """A proposed category for one transaction, from an LLM. Never applied
    automatically - shown as a badge the user clicks to accept, exactly like a rule
    suggestion. One row per transaction; re-running generation replaces a pending row
    rather than piling up duplicates.
    """

    __tablename__ = "ai_suggestions"
    __table_args__ = (UniqueConstraint("transaction_id", name="uq_ai_suggestion_transaction"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    transaction_id: Mapped[int] = mapped_column(ForeignKey("transactions.id", ondelete="CASCADE"))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"))
    reasoning: Mapped[str | None] = mapped_column(Text)
    # The model's own self-reported certainty (0-1), so a confidence threshold can
    # filter out its shakier guesses. Nullable: older rows predate this field.
    confidence: Mapped[float | None] = mapped_column(Numeric(5, 4))
    # Which model produced this, so a suggestion stays traceable if the model or
    # prompt changes later.
    model: Mapped[str] = mapped_column(String(60))
    status: Mapped[SuggestionStatus] = mapped_column(
        Enum(SuggestionStatus, name="suggestion_status"), default=SuggestionStatus.pending
    )
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    transaction: Mapped[Transaction] = relationship()
    category: Mapped[Category] = relationship()


class RuleSuggestion(Base):
    """A proposed rule. Never applied automatically - the user confirms it first."""

    __tablename__ = "rule_suggestions"
    __table_args__ = (
        UniqueConstraint("match_field", "pattern", "category_id", name="uq_suggestion_pattern"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    match_field: Mapped[MatchField] = mapped_column(
        Enum(MatchField, name="match_field"), default=MatchField.any_text
    )
    match_type: Mapped[MatchType] = mapped_column(
        Enum(MatchType, name="match_type"), default=MatchType.contains
    )
    pattern: Mapped[str] = mapped_column(String(500))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"))
    occurrences: Mapped[int] = mapped_column(Integer, default=1)
    purity: Mapped[float] = mapped_column(Numeric(5, 4), default=1)
    reason: Mapped[str | None] = mapped_column(Text)
    status: Mapped[SuggestionStatus] = mapped_column(
        Enum(SuggestionStatus, name="suggestion_status"), default=SuggestionStatus.pending
    )
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    category: Mapped[Category] = relationship()


# --------------------------------------------------------------------------------------
# Recurring costs
# --------------------------------------------------------------------------------------
class RecurringSeries(Base):
    __tablename__ = "recurring_series"
    __table_args__ = (UniqueConstraint("series_key", name="uq_recurring_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    series_key: Mapped[str] = mapped_column(String(64), index=True)
    # The grouping key the detector used ("iban:NL..." or "naam:esso vissers").
    # Stored so listing a series' transactions cannot drift from how it was detected.
    match_key: Mapped[str] = mapped_column(String(255), default="", server_default="")
    label: Mapped[str] = mapped_column(String(255))
    account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"))
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL")
    )
    counterparty_name: Mapped[str | None] = mapped_column(String(255))
    counterparty_iban: Mapped[str | None] = mapped_column(String(34))

    occurrences: Mapped[int] = mapped_column(Integer, default=0)
    average_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    min_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    max_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    median_interval_days: Mapped[int] = mapped_column(Integer, default=0)
    cadence: Mapped[str] = mapped_column(String(20), default="unknown")
    # "debit" for money going out, "credit" for money coming in. Amounts are stored
    # unsigned, so without this a salary and a bill of the same size read the same.
    direction: Mapped[str] = mapped_column(String(10), default="debit", server_default="debit")
    confidence: Mapped[float] = mapped_column(Numeric(5, 4), default=0)
    first_seen: Mapped[dt.date | None] = mapped_column(Date)
    last_seen: Mapped[dt.date | None] = mapped_column(Date)
    next_expected: Mapped[dt.date | None] = mapped_column(Date)
    is_dismissed: Mapped[bool] = mapped_column(Boolean, default=False)
    is_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    detected_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    account: Mapped[Account | None] = relationship()
    category: Mapped[Category | None] = relationship()
