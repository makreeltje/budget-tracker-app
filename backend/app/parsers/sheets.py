"""Migration parser for the existing Google Sheets administration.

Reads an export of the 'Invoer BANK' tab. Its 'Tag' column holds two years of
hand-assigned categories - the most valuable data in the migration, because it seeds
the automatic categorisation rules.
"""

from __future__ import annotations

from app.models import SourceType
from app.parsers.base import ParsedTransaction, ParseResult, RowError, UnsupportedFileError
from app.parsers.container import is_spreadsheet
from app.parsers.headers import build_index, find_header_row
from app.parsers.normalize import (
    ParseError,
    bank_from_iban,
    clean_text,
    normalize_iban,
    parse_date,
    parse_decimal,
)

SHEET_NAME = "Invoer BANK"

COLUMNS = [
    "Account",
    "Date",
    "Currency Code",
    "Debit/credit",
    "Amount (EUR)",
    "Counterparty account number",
    "Counterparty name",
    "Value date",
    "Transaction type",
    "Description",
    "Tag",
]

_DEBIT_TOKENS = {"d", "db", "debet", "debit", "af", "-"}
_CREDIT_TOKENS = {"c", "cr", "credit", "bij", "+"}


def parse(data: bytes, filename: str | None = None) -> ParseResult:
    """Accepts both a CSV export and an .xlsx/.xls export of the tab."""
    if is_spreadsheet(data):
        from app.parsers.workbook import best_sheet

        # The whole administration can be uploaded in one go: the entry tab is found
        # among the settings and overview tabs by its columns.
        rows = best_sheet(data, COLUMNS, preferred_name=SHEET_NAME)
    else:
        from app.parsers.asn import read_rows as read_csv_rows

        rows = [list(row) for row in read_csv_rows(data)]
    return parse_rows(rows, filename=filename)


def parse_rows(rows: list[list[object]], filename: str | None = None) -> ParseResult:
    if not rows:
        raise UnsupportedFileError("Leeg bestand")

    result = ParseResult(source_type=SourceType.sheets_invoer_bank, filename=filename)
    header_index = find_header_row(rows, COLUMNS)
    if header_index is None:
        if len(rows[0]) < len(COLUMNS):
            raise UnsupportedFileError(
                f"'Invoer BANK'-export verwacht {len(COLUMNS)} kolommen, gevonden {len(rows[0])}"
            )
        index = {name: position for position, name in enumerate(COLUMNS)}
        data_rows = list(enumerate(rows, start=1))
        result.warnings.append("Geen kolomkoppen herkend; kolommen op positie gelezen.")
    else:
        index = build_index(rows[header_index], COLUMNS)
        if "Date" not in index or "Amount (EUR)" not in index:
            raise UnsupportedFileError("'Invoer BANK'-export mist Date/Amount (EUR)")
        if "Tag" not in index:
            result.warnings.append(
                "Kolom 'Tag' ontbreekt: transacties worden zonder categorie gemigreerd."
            )
        data_rows = list(enumerate(rows[header_index + 1 :], start=header_index + 2))

    for row_number, row in data_rows:
        try:
            transaction = _parse_row(row, index, row_number)
        except (ParseError, ValueError) as exc:
            result.errors.append(
                RowError(row=row_number, message=str(exc), raw=_raw_dict(row, index))
            )
            continue
        if transaction is not None:
            result.transactions.append(transaction)
    return result


def _cell(row: list[object], index: dict[str, int], name: str) -> object:
    position = index.get(name)
    if position is None or position >= len(row):
        return None
    return row[position]


def _raw_dict(row: list[object], index: dict[str, int]) -> dict:
    raw = {}
    for name in COLUMNS:
        value = clean_text(_cell(row, index, name))
        if value is not None:
            raw[name] = value
    return raw


def _parse_row(
    row: list[object], index: dict[str, int], row_number: int
) -> ParsedTransaction | None:
    iban = normalize_iban(_cell(row, index, "Account"))
    booking_date = parse_date(_cell(row, index, "Date"))
    amount_raw = _cell(row, index, "Amount (EUR)")

    if not iban and booking_date is None and not clean_text(amount_raw):
        return None
    if not iban:
        raise ValueError("Account (IBAN) ontbreekt")
    if booking_date is None:
        raise ValueError("Date ontbreekt of is onleesbaar")

    amount = parse_decimal(amount_raw)
    if amount is None:
        raise ValueError("Amount (EUR) ontbreekt")

    direction = (clean_text(_cell(row, index, "Debit/credit")) or "").lower()
    if direction in _DEBIT_TOKENS:
        amount = -abs(amount)
    elif direction in _CREDIT_TOKENS:
        amount = abs(amount)
    elif amount == 0 or amount < 0:
        pass
    else:
        raise ValueError(f"Onbekende Debit/credit-waarde {direction!r} bij een ongetekend bedrag")

    return ParsedTransaction(
        account_iban=iban,
        bank=bank_from_iban(iban),
        booking_date=booking_date,
        value_date=parse_date(_cell(row, index, "Value date")),
        amount=amount,
        currency=(clean_text(_cell(row, index, "Currency Code")) or "EUR")[:3].upper(),
        counterparty_iban=normalize_iban(_cell(row, index, "Counterparty account number")),
        counterparty_name=clean_text(_cell(row, index, "Counterparty name")),
        description=clean_text(_cell(row, index, "Description")) or "",
        payment_method=clean_text(_cell(row, index, "Transaction type")),
        category_hint=clean_text(_cell(row, index, "Tag")),
        source_type=SourceType.sheets_invoer_bank,
        raw=_raw_dict(row, index),
        source_row=row_number,
    )
