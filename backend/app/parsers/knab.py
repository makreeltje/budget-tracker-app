"""KNAB export, 16 columns.

KNAB hands out the same 16 columns in two containers: a spreadsheet with a
'Transacties' worksheet, and a semicolon-separated CSV that opens with a
``KNAB EXPORT`` banner line above the header. Savings-account exports use a plain
account number instead of an IBAN. All of that is one format here.
"""

from __future__ import annotations

from decimal import Decimal

from app.models import SourceType
from app.parsers.base import ParsedTransaction, ParseResult, RowError, UnsupportedFileError
from app.parsers.container import is_spreadsheet
from app.parsers.headers import build_index, find_header_row
from app.parsers.normalize import (
    ParseError,
    clean_text,
    normalize_iban,
    parse_date,
    parse_decimal,
)
from app.parsers.workbook import best_sheet

BANK = "KNAB"
SHEET_NAME = "Transacties"

COLUMNS = [
    "Rekeningnummer",
    "Transactiedatum",
    "Valutacode",
    "CreditDebet",
    "Bedrag",
    "Tegenrekeningnummer",
    "Tegenrekeninghouder",
    "Valutadatum",
    "Betaalwijze",
    "Omschrijving",
    "Type betaling",
    "Machtigingsnummer",
    "Incassant ID",
    "Adres",
    "Referentie",
    "Boekdatum",
]

# 'D'/'C' is what the sample contains; the longer spellings are accepted defensively.
_DEBIT_TOKENS = {"d", "db", "debet", "debit", "af", "-"}
_CREDIT_TOKENS = {"c", "cr", "credit", "bij", "+"}


def read_rows(data: bytes) -> list[list[object]]:
    """Read the payload as a sheet or as delimited text, whichever it is."""
    if is_spreadsheet(data):
        return best_sheet(data, COLUMNS, preferred_name=SHEET_NAME)
    from app.parsers.asn import read_rows as read_delimited_rows

    return [list(row) for row in read_delimited_rows(data)]


def parse(data: bytes, filename: str | None = None) -> ParseResult:
    rows = read_rows(data)
    if not rows:
        raise UnsupportedFileError("Leeg KNAB-bestand")

    header_index = find_header_row(rows, COLUMNS)
    result = ParseResult(source_type=SourceType.knab_xls, filename=filename)

    if header_index is None:
        # No recognisable header: fall back to the documented fixed column order.
        if len(rows[0]) < len(COLUMNS):
            raise UnsupportedFileError(
                f"KNAB-export verwacht {len(COLUMNS)} kolommen, gevonden {len(rows[0])}"
            )
        index = {name: position for position, name in enumerate(COLUMNS)}
        data_rows = list(enumerate(rows, start=1))
        result.warnings.append(
            "Geen kolomkoppen herkend; kolommen zijn op positie gelezen volgens de "
            "gedocumenteerde KNAB-volgorde."
        )
    else:
        index = build_index(rows[header_index], COLUMNS)
        missing = [name for name in COLUMNS if name not in index]
        if missing:
            result.warnings.append(f"Ontbrekende KNAB-kolommen: {', '.join(missing)}")
        if "Rekeningnummer" not in index or "Bedrag" not in index:
            raise UnsupportedFileError(
                "KNAB-export mist verplichte kolommen (Rekeningnummer/Bedrag)"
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
    iban = normalize_iban(_cell(row, index, "Rekeningnummer"))
    booking_date = parse_date(_cell(row, index, "Transactiedatum"))
    amount_raw = _cell(row, index, "Bedrag")

    if not iban and booking_date is None and amount_raw in (None, ""):
        return None  # blank/filler row

    if not iban:
        raise ValueError("Rekeningnummer ontbreekt")
    if booking_date is None:
        raise ValueError("Transactiedatum ontbreekt of is onleesbaar")

    # The sample uses '.' as decimal separator, but the heuristic stays enabled so a
    # locale switch in a future export does not silently change amounts by 100x.
    amount = parse_decimal(amount_raw)
    if amount is None:
        raise ValueError("Bedrag ontbreekt")

    direction = (clean_text(_cell(row, index, "CreditDebet")) or "").lower()
    if direction in _DEBIT_TOKENS:
        amount = -abs(amount)
    elif direction in _CREDIT_TOKENS:
        amount = abs(amount)
    elif amount < 0:
        pass  # already signed
    else:
        raise ValueError(
            f"Onbekende CreditDebet-waarde {direction!r} bij een ongetekend bedrag; "
            "richting van de transactie is niet vast te stellen"
        )

    description = clean_text(_cell(row, index, "Omschrijving")) or ""
    return ParsedTransaction(
        account_iban=iban,
        bank=BANK,
        booking_date=booking_date,
        value_date=parse_date(_cell(row, index, "Valutadatum")),
        amount=Decimal(amount),
        currency=(clean_text(_cell(row, index, "Valutacode")) or "EUR")[:3].upper(),
        counterparty_iban=normalize_iban(_cell(row, index, "Tegenrekeningnummer")),
        counterparty_name=clean_text(_cell(row, index, "Tegenrekeninghouder")),
        description=description,
        payment_method=clean_text(_cell(row, index, "Betaalwijze")),
        source_code=clean_text(_cell(row, index, "Type betaling")),
        mandate_id=clean_text(_cell(row, index, "Machtigingsnummer")),
        creditor_id=clean_text(_cell(row, index, "Incassant ID")),
        reference=clean_text(_cell(row, index, "Referentie")),
        source_type=SourceType.knab_xls,
        raw=_raw_dict(row, index),
        source_row=row_number,
    )
