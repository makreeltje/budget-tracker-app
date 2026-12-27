"""Shared types for all bank-export parsers."""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field
from decimal import Decimal

from app.models import SourceType


@dataclass(slots=True)
class ParsedTransaction:
    """One transaction in the internal representation, before it hits the database.

    ``amount`` is always signed with expenses negative, regardless of whether the
    source expressed direction as D/C (KNAB) or as a sign (ASN).
    """

    account_iban: str
    bank: str
    booking_date: dt.date
    amount: Decimal
    source_type: SourceType
    description: str = ""
    currency: str = "EUR"
    value_date: dt.date | None = None
    balance_before: Decimal | None = None
    counterparty_iban: str | None = None
    counterparty_name: str | None = None
    payment_method: str | None = None
    source_code: str | None = None
    mandate_id: str | None = None
    creditor_id: str | None = None
    reference: str | None = None
    statement_number: str | None = None
    # Only the Google Sheets migration carries a pre-assigned category.
    category_hint: str | None = None
    raw: dict = field(default_factory=dict)
    # 1-based row number in the source file, for error reporting.
    source_row: int | None = None


@dataclass(slots=True)
class RowError:
    row: int
    message: str
    raw: dict | None = None


@dataclass(slots=True)
class ParseResult:
    source_type: SourceType
    transactions: list[ParsedTransaction] = field(default_factory=list)
    errors: list[RowError] = field(default_factory=list)
    # Free-form notes surfaced to the user (unknown type codes, missing columns, ...).
    warnings: list[str] = field(default_factory=list)
    filename: str | None = None

    @property
    def rows_total(self) -> int:
        return len(self.transactions) + len(self.errors)


class UnsupportedFileError(ValueError):
    """The file does not match any known export structure."""
