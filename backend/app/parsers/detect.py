"""Format detection.

Detection is driven entirely by the *structure* of the file - column names and, as a
fallback, column count. Filenames are never used: both banks embed IBANs and date
ranges in their filenames and are free to change that pattern.
"""

from __future__ import annotations

import re
import zipfile

from app.models import SourceType
from app.parsers import asn, knab, sheets
from app.parsers.base import ParseResult, UnsupportedFileError
from app.parsers.container import as_stream, is_spreadsheet, is_zip_archive
from app.parsers.headers import norm_header, overlap_score
from app.parsers.normalize import (
    ParseError,
    is_valid_iban,
    normalize_iban,
    parse_date,
    parse_decimal,
)

_MIN_HEADER_SCORE = 0.5
_IBAN_SHAPE = re.compile(r"^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$")


def detect(data: bytes, filename: str | None = None) -> SourceType:
    """Return the source type, or raise ``UnsupportedFileError`` with a useful message."""
    if is_zip_archive(data):
        raise UnsupportedFileError(
            "Dit is een archief (.zip); pak het uit en verwerk de bestanden afzonderlijk"
        )

    if data.startswith(b"%PDF-"):
        from app.parsers import ics

        if not ics.looks_like_ics(data):
            raise UnsupportedFileError(
                "Onbekend PDF-bestand; op dit moment wordt alleen een ICS-"
                "creditcardafschrift herkend"
            )
        return SourceType.ics_pdf

    if is_spreadsheet(data):
        from app.parsers.workbook import read_sheets

        return _detect_from_sheets(read_sheets(data))

    rows = asn.read_rows(data)
    if not rows:
        raise UnsupportedFileError("Leeg bestand")

    asn_score = max(overlap_score(row, asn.COLUMNS) for row in rows[:5])
    sheets_score = max(overlap_score(row, sheets.COLUMNS) for row in rows[:5])
    knab_score = max(overlap_score(row, knab.COLUMNS) for row in rows[:5])

    best = max(
        (asn_score, SourceType.asn_csv),
        (sheets_score, SourceType.sheets_invoer_bank),
        (knab_score, SourceType.knab_xls),
        key=lambda pair: pair[0],
    )
    if best[0] >= _MIN_HEADER_SCORE:
        return best[1]

    # Headerless CSV: ASN ships its export without column names.
    if _looks_like_headerless_asn(rows[0]):
        return SourceType.asn_csv
    if len(rows[0]) == len(sheets.COLUMNS):
        return SourceType.sheets_invoer_bank

    raise UnsupportedFileError(_unknown_message(rows[0]))


def _detect_from_sheets(workbook: list[tuple[str, list[list[object]]]]) -> SourceType:
    """Score every sheet: a Google Sheets export puts the entry tab among others."""
    if not workbook:
        raise UnsupportedFileError("Leeg bestand")
    rows = workbook[0][1]
    knab_score = max(
        (overlap_score(row, knab.COLUMNS) for _, sheet in workbook for row in sheet[:15]),
        default=0.0,
    )
    sheets_score = max(
        (overlap_score(row, sheets.COLUMNS) for _, sheet in workbook for row in sheet[:15]),
        default=0.0,
    )
    if knab_score >= sheets_score and knab_score >= _MIN_HEADER_SCORE:
        return SourceType.knab_xls
    if sheets_score >= _MIN_HEADER_SCORE:
        return SourceType.sheets_invoer_bank
    width = max(len(row) for row in rows[:15])
    if width == len(knab.COLUMNS):
        return SourceType.knab_xls
    if width == len(sheets.COLUMNS):
        return SourceType.sheets_invoer_bank
    raise UnsupportedFileError(_unknown_message(rows[0]))


def _looks_like_headerless_asn(row: list[str]) -> bool:
    """ASN data row: a date in column 1, an IBAN in column 2, an amount in column 11.

    A checksum-valid IBAN is the strongest signal, but it is not required: together
    with the column count, the date and the amount the shape is already unambiguous,
    and a future export must not be rejected over a single odd account reference.
    """
    if len(row) < len(asn.COLUMNS):
        return False
    try:
        if parse_date(row[0]) is None:
            return False
        amount = parse_decimal(row[10], decimal_sep=asn.DECIMAL_SEP)
    except ParseError:
        return False
    if amount is None:
        return False
    candidate = normalize_iban(row[1])
    if is_valid_iban(candidate):
        return True
    return bool(candidate and _IBAN_SHAPE.match(candidate))


def _unknown_message(first_row: list) -> str:
    found = ", ".join(str(cell) for cell in first_row[:25] if str(cell).strip())
    return (
        "Onbekende bestandsstructuur. Verwacht: KNAB (16 kolommen), ASN (19 kolommen, "
        f"puntkomma-gescheiden) of 'Invoer BANK' (11 kolommen). Gevonden kolommen: {found}"
    )


def parse(data: bytes, filename: str | None = None) -> ParseResult:
    """Detect the format and parse. Raises ``UnsupportedFileError`` for archives."""
    source_type = detect(data, filename)
    if source_type is SourceType.knab_xls:
        return knab.parse(data, filename)
    if source_type is SourceType.asn_csv:
        return asn.parse(data, filename)
    if source_type is SourceType.ics_pdf:
        from app.parsers import ics

        return ics.parse(data, filename)
    return sheets.parse(data, filename)


def iter_archive(data: bytes) -> list[tuple[str, bytes]]:
    """Expand a .zip (the ASN download bundles one CSV per account)."""
    members: list[tuple[str, bytes]] = []
    with zipfile.ZipFile(as_stream(data)) as archive:
        for info in archive.infolist():
            name = info.filename
            if (
                info.is_dir()
                or name.startswith("__MACOSX/")
                or name.rsplit("/", 1)[-1].startswith(".")
            ):
                continue
            members.append((name, archive.read(info)))
    return members


__all__ = ["detect", "parse", "iter_archive", "is_zip_archive", "is_spreadsheet", "norm_header"]
