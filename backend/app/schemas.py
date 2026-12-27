"""Pydantic request/response models."""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.models import (
    CategorySource,
    Direction,
    MatchField,
    MatchType,
    SourceType,
    SuggestionStatus,
)


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------------------------- auth
class UserOut(ORMModel):
    id: int
    username: str
    email: str | None = None
    display_name: str | None = None


class LoginRequest(BaseModel):
    username: str
    password: str


class AuthOptions(BaseModel):
    oidc_enabled: bool
    local_enabled: bool
    needs_bootstrap: bool
    # A public demo instance: no login screen, invented data, and the destructive or
    # billable endpoints refuse. See settings.demo_mode.
    demo_mode: bool = False


class BootstrapRequest(BaseModel):
    username: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=8, max_length=72)
    email: str | None = None


# ------------------------------------------------------------------------ accounts
class AccountOut(ORMModel):
    id: int
    iban: str
    bank: str
    name: str
    currency: str
    is_active: bool
    include_in_budget: bool
    # Everything on this account feeds the "Sparen" line: money in is saved, money out
    # is saved less. Stays out of income and expenses.
    is_savings: bool = False
    sort_order: int
    transaction_count: int = 0
    first_seen: dt.date | None = None
    last_seen: dt.date | None = None
    # What the account held before its first imported transaction. Only needed for banks
    # that report no running balance (KNAB); None means "not set".
    opening_balance: Decimal | None = None
    # Derived from the bank's own balance where it reports one (ASN), otherwise from
    # opening_balance plus the transactions. None when neither is available.
    current_balance: Decimal | None = None
    balance_as_of: dt.date | None = None
    # True when current_balance rests on opening_balance instead of the bank's own
    # figure, so the UI can be honest about how solid the number is.
    balance_is_derived: bool = False


class AccountUpdate(BaseModel):
    name: str | None = None
    bank: str | None = None
    is_active: bool | None = None
    include_in_budget: bool | None = None
    is_savings: bool | None = None
    sort_order: int | None = None
    # Explicit null clears it again.
    opening_balance: Decimal | None = None


# ---------------------------------------------------------------------- categories
class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    kind: str = "expense"
    color: str | None = None
    sort_order: int = 0
    default_monthly_budget: Decimal | None = None


class CategoryUpdate(BaseModel):
    name: str | None = None
    kind: str | None = None
    color: str | None = None
    sort_order: int | None = None
    default_monthly_budget: Decimal | None = None
    is_archived: bool | None = None


class CategoryOut(ORMModel):
    id: int
    name: str
    kind: str
    # `color` is what you picked, or null for automatic; `effective_color` is what to
    # draw either way.
    color: str | None
    effective_color: str = "#94a3b8"
    sort_order: int
    default_monthly_budget: Decimal | None
    is_archived: bool
    transaction_count: int = 0
    # What a delete takes along (ondelete=CASCADE), so the confirmation can say so.
    rule_count: int = 0
    budget_count: int = 0


# ------------------------------------------------------------------------- budgets
class BudgetIn(BaseModel):
    category_id: int
    year: int = Field(ge=2000, le=2100)
    month: int = Field(ge=1, le=12)
    amount: Decimal
    note: str | None = None


class BudgetOut(ORMModel):
    id: int
    category_id: int
    year: int
    month: int
    amount: Decimal
    note: str | None


class BudgetBulkIn(BaseModel):
    year: int
    items: list[BudgetIn]


class BudgetCopyIn(BaseModel):
    from_year: int
    to_year: int
    overwrite: bool = False


# -------------------------------------------------------------------- transactions
class TransactionOut(ORMModel):
    id: int
    account_id: int
    account_iban: str | None = None
    account_name: str | None = None
    bank: str | None = None
    booking_date: dt.date
    value_date: dt.date | None
    amount: Decimal
    currency: str
    counterparty_iban: str | None
    counterparty_name: str | None
    description: str
    payment_method: str | None
    payment_kind: str | None
    category_id: int | None
    category_name: str | None = None
    category_source: CategorySource
    is_internal_transfer: bool
    source_type: SourceType
    source_code: str | None
    reference: str | None
    notes: str | None


class TransactionDetail(TransactionOut):
    """Everything stored about one transaction, including the untouched source row."""

    balance_before: Decimal | None = None
    mandate_id: str | None = None
    creditor_id: str | None = None
    statement_number: str | None = None
    value_date: dt.date | None = None
    import_batch_id: int | None = None
    dedup_hash: str | None = None
    created_at: dt.datetime | None = None
    raw: dict | None = None


class CoveredSpending(BaseModel):
    """What actually left the receiving account after a transfer funded it."""

    account_id: int
    account_name: str | None = None
    bank: str | None = None
    date_from: dt.date
    date_to: dt.date
    total: Decimal
    count: int
    items: list[TransactionOut]


class TransactionDetailResponse(BaseModel):
    transaction: TransactionDetail
    # The other side of the same transfer, on your other account.
    counterpart: TransactionOut | None = None
    covered: CoveredSpending | None = None
    double_counted: bool = False


class TransactionPage(BaseModel):
    items: list[TransactionOut]
    total: int
    limit: int
    offset: int
    sum_amount: Decimal


class TransactionIdList(BaseModel):
    """Every id matching a filter, so "select all" works across pages."""

    ids: list[int]
    total: int
    # True when the match exceeded the cap and not every id is listed.
    truncated: bool = False


class UncategorisedGroup(BaseModel):
    """One merchant's worth of "te categoriseren" rows, collapsed into a single
    decision - see merchant_group_key() in parsers/normalize.py, the same key rule
    suggestions are derived from."""

    key: str
    label: str
    count: int
    total_amount: Decimal
    transaction_ids: list[int]
    sample: list[TransactionOut]
    # Filled only when an earlier categorisation of this same merchant is unambiguous
    # (>= rule_suggestion_min_purity) - a hint, never applied on its own.
    suggested_category_id: int | None = None
    suggested_category_name: str | None = None


class TransactionUpdate(BaseModel):
    category_id: int | None = None
    notes: str | None = None
    is_internal_transfer: bool | None = None
    # When true, a rule suggestion is proposed for this merchant (never applied).
    suggest_rule: bool = True


class PreviousCategory(BaseModel):
    transaction_id: int
    category_id: int | None


class BulkCategorise(BaseModel):
    transaction_ids: list[int]
    category_id: int | None
    suggest_rule: bool = False


class BulkRestore(BaseModel):
    items: list[PreviousCategory]


# --------------------------------------------------------------------------- rules
class RuleIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category_id: int
    match_field: MatchField = MatchField.any_text
    match_type: MatchType = MatchType.contains
    pattern: str = Field(min_length=1, max_length=500)
    direction: Direction = Direction.both
    account_id: int | None = None
    amount_min: Decimal | None = None
    amount_max: Decimal | None = None
    priority: int = 100
    is_active: bool = True


class RuleUpdate(BaseModel):
    name: str | None = None
    category_id: int | None = None
    match_field: MatchField | None = None
    match_type: MatchType | None = None
    pattern: str | None = None
    direction: Direction | None = None
    account_id: int | None = None
    amount_min: Decimal | None = None
    amount_max: Decimal | None = None
    priority: int | None = None
    is_active: bool | None = None


class RuleOut(ORMModel):
    id: int
    name: str
    category_id: int
    category_name: str | None = None
    match_field: MatchField
    match_type: MatchType
    pattern: str
    direction: Direction
    account_id: int | None
    amount_min: Decimal | None
    amount_max: Decimal | None
    priority: int
    is_active: bool
    origin: str
    times_applied: int


class RuleTestResult(BaseModel):
    matches: int
    sample: list[TransactionOut]
    # Of `matches`: how many already carry a *different* category (accepting this
    # pattern would silently overwrite a choice someone already made) versus how many
    # are still in the "te categoriseren" inbox (the actually-safe part of the match).
    would_recategorise: int
    would_fill: int
    # Active rules of the same field whose pattern overlaps this one - see
    # find_overlapping_rules(). Empty in the common case; non-empty means accepting
    # this would create a rule that is redundant with (or silently shadowed by, or
    # shadows) one that already exists.
    conflicting_rules: list[RuleOut] = []


class SuggestionOut(ORMModel):
    id: int
    match_field: MatchField
    match_type: MatchType
    pattern: str
    category_id: int
    category_name: str | None = None
    occurrences: int
    purity: float
    reason: str | None
    status: SuggestionStatus
    created_at: dt.datetime


class SuggestionAccept(BaseModel):
    apply_to_existing: bool = True
    only_uncategorised: bool = True
    priority: int = 100


class SuggestionAcceptResult(BaseModel):
    rule: RuleOut
    updated: int
    # Same shape/purpose as BulkCategoriseResult.previous below - reused directly by
    # the frontend's undo via POST /api/transactions/bulk-restore.
    previous: list[PreviousCategory]


class BulkCategoriseResult(BaseModel):
    updated: int
    suggestions: list[SuggestionOut]
    # What each transaction's category was right before this call, one entry per
    # updated transaction - lets an undo restore each one to its own previous value
    # instead of a single shared one.
    previous: list[PreviousCategory]


class DeriveRequest(BaseModel):
    min_occurrences: int | None = None
    min_purity: float | None = None


class RuleStats(BaseModel):
    active_rules: int
    # Of all categorised transactions: how many carry category_source == "rule" -
    # whether the rule set is actually doing anything, not just how big it is.
    rule_categorised: int
    categorised_total: int
    pending_suggestions: int
    # Active rules involved in at least one overlap with another active rule - see
    # find_overlapping_active_rule_ids().
    overlapping_rule_ids: list[int]


# ------------------------------------------------------------------ ai suggestions
class AiSuggestionOut(ORMModel):
    id: int
    transaction_id: int
    category_id: int
    category_name: str | None = None
    reasoning: str | None
    # The model's own self-reported certainty (0-1). Null for suggestions generated
    # before this field existed.
    confidence: float | None
    model: str
    status: SuggestionStatus
    created_at: dt.datetime


class AiStatusOut(BaseModel):
    configured: bool
    model: str
    batch_size: int
    pending_count: int
    uncategorised_count: int
    # Suggestions generated in the rolling last 30 days.
    generations_last_30_days: int


class AiSettingsOut(BaseModel):
    batch_size: int
    excluded_categories: str
    model: str
    confidence_threshold: float
    # The env-var value each field falls back to - lets the settings form show what
    # "reset to default" would restore, without hardcoding it client-side.
    default_batch_size: int
    default_excluded_categories: str
    default_model: str
    default_confidence_threshold: float


class AiSettingsUpdate(BaseModel):
    # Omit a field to leave it as-is; send it as an empty string (or, for the two
    # numeric fields, explicit null) to reset that one field back to its env default.
    batch_size: int | None = Field(default=None, gt=0)
    excluded_categories: str | None = None
    model: str | None = None
    confidence_threshold: float | None = Field(default=None, ge=0.0, le=1.0)


class AiGenerateRequest(BaseModel):
    limit: int | None = None
    # When set, judge exactly these transactions instead of the unscoped inbox -
    # what the "AI-suggesties voor selectie" action on the transaction list sends.
    transaction_ids: list[int] | None = None


class AiGenerateResult(BaseModel):
    created: int
    suggestions: list[AiSuggestionOut]
    # Batches that failed even after a retry (Gemini overloaded, rate limited, ...).
    # A non-zero count means fewer transactions were judged than requested - the rest
    # were skipped, not silently decided "GEEN".
    failed_batches: int = 0


class AiAcceptAllResult(BaseModel):
    accepted: int
    suggestions: list[AiSuggestionOut]


# ------------------------------------------------------------------------- imports
class ImportFileReport(BaseModel):
    filename: str
    source_type: str
    rows_total: int
    imported: int
    duplicates: int
    failed: int
    auto_categorised: int
    uncategorised: int
    new_accounts: list[str]
    new_categories: list[str]
    account_ids: list[int] = []
    internal_transfers_flagged: int = 0
    ics_collections_flagged: int = 0
    categories_adopted: int = 0
    warnings: list[str]
    errors: list[dict]
    batch_id: int | None


class BalanceGap(BaseModel):
    """A break in the reported balance chain: a transaction is probably missing
    between two imports."""

    account_id: int
    account_name: str
    bank: str
    after_date: dt.date
    before_date: dt.date
    expected_balance: Decimal
    actual_balance: Decimal
    difference: Decimal


class ImportResponse(BaseModel):
    files: list[ImportFileReport]
    totals: dict
    balance_gaps: list[BalanceGap] = []


class ImportBatchOut(ORMModel):
    id: int
    filename: str
    source_type: SourceType
    status: str
    rows_total: int
    rows_imported: int
    rows_duplicate: int
    rows_failed: int
    rows_auto_categorised: int
    created_at: dt.datetime
    finished_at: dt.datetime | None


# ----------------------------------------------------------------------- recurring
class RecurringOut(ORMModel):
    id: int
    label: str
    account_id: int | None
    account_name: str | None = None
    bank: str | None = None
    category_id: int | None
    category_name: str | None = None
    counterparty_name: str | None
    counterparty_iban: str | None
    occurrences: int
    average_amount: Decimal
    min_amount: Decimal
    max_amount: Decimal
    median_interval_days: int
    cadence: str
    direction: str = "debit"
    confidence: float
    first_seen: dt.date | None
    last_seen: dt.date | None
    next_expected: dt.date | None
    # The date the series is *actually* next due, stepped forward from the stored
    # snapshot; null once it has missed too many turns to still be called late. The
    # dashboard has always used this figure, while this list showed the raw
    # next_expected - so the two disagreed about a series that had stopped.
    expected_on: dt.date | None = None
    is_stopped: bool = False
    days_silent: int | None = None
    is_confirmed: bool
    is_dismissed: bool


class RecurringUpdate(BaseModel):
    is_confirmed: bool | None = None
    is_dismissed: bool | None = None
    category_id: int | None = None
