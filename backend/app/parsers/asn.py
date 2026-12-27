"""ASN export (.csv, semicolon separated, 19 columns, one file per account).

Real ASN downloads ship *without* a header row, but an export that does carry one
must parse identically, so both shapes are supported.
"""

from __future__ import annotations

import csv
import io

from app.models import SourceType
from app.parsers.base import ParsedTransaction, ParseResult, RowError, UnsupportedFileError
from app.parsers.headers import build_index, norm_header
from app.parsers.normalize import (
    ParseError,
    clean_text,
    normalize_iban,
    parse_date,
    parse_decimal,
)

BANK = "ASN"

COLUMNS = [
    "Datum",
    "Je rekening",
    "Van / naar",
    "Naam",
    "Adres",
    "Postcode",
    "Woonplaats",
    "Valuta saldo",
    "Saldo voor boeking",
    "Valuta",
    "Bedrag bij / af",
    "Verwerkingsdatum",
    "Valutadatum",
    "Code",
    "Type",
    "Volgnummer",
    "Betalingskenmerk",
    "Omschrijving",
    "Afschriftnummer",
]

# Unknown codes are kept verbatim and reported as a warning rather than treated as an
# error - ASN may add codes at any time.
KNOWN_TYPE_CODES = {
    "BEA": "pinbetaling",
    "GEA": "geldopname",
    "OVS": "online betaling",
    "RTI": "ontvangen betaling",
    "EIC": "europese incasso",
    "NGI": "interne overboeking",
    "BIJ": "rente bijschrijving",
    "POV": "periodieke overboeking",
    "IDE": "iDEAL",
    "BVZ": "betaalverzoek",
    "IOI": "directe overboeking",
    "IOS": "directe overboeking",
}

# ASN is not consistent about this: the exports seen in practice use a comma, while
# ASN's own file description documents a dot ("238.45"). Forcing either one turns the
# other into a 100x error, so the separator is inferred per value instead - which is
# unambiguous as long as amounts carry at most two decimals.
DECIMAL_SEP = None


def decode(data: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def sniff_delimiter(text: str) -> str:
    first_line = text.splitlines()[0] if text.splitlines() else ""
    counts = {sep: first_line.count(sep) for sep in (";", ",", "\t", "|")}
    best = max(counts, key=lambda key: counts[key])
    return best if counts[best] > 0 else ";"


def read_rows(data: bytes) -> list[list[str]]:
    text = decode(data)
    delimiter = sniff_delimiter(text)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, quotechar='"')
    return [row for row in reader if any(cell.strip() for cell in row)]


def looks_like_header(row: list[str]) -> bool:
    normalised = {norm_header(cell) for cell in row}
    return len({norm_header(c) for c in COLUMNS} & normalised) >= 6


def parse(data: bytes, filename: str | None = None) -> ParseResult:
    rows = read_rows(data)
    if not rows:
        raise UnsupportedFileError("Leeg ASN-bestand")

    result = ParseResult(source_type=SourceType.asn_csv, filename=filename)

    if looks_like_header(rows[0]):
        index = build_index(rows[0], COLUMNS)
        data_rows = list(enumerate(rows[1:], start=2))
        if "Datum" not in index or "Bedrag bij / af" not in index:
            raise UnsupportedFileError(
                "ASN-export mist verplichte kolommen (Datum/Bedrag bij / af)"
            )
    else:
        if len(rows[0]) < len(COLUMNS):
            raise UnsupportedFileError(
                f"ASN-export verwacht {len(COLUMNS)} kolommen, gevonden {len(rows[0])}"
            )
        index = {name: position for position, name in enumerate(COLUMNS)}
        data_rows = list(enumerate(rows, start=1))

    unknown_codes: set[str] = set()
    for row_number, row in data_rows:
        try:
            transaction = _parse_row(row, index, row_number, unknown_codes)
        except (ParseError, ValueError) as exc:
            result.errors.append(
                RowError(row=row_number, message=str(exc), raw=_raw_dict(row, index))
            )
            continue
        if transaction is not None:
            result.transactions.append(transaction)

    if unknown_codes:
        result.warnings.append(
            "Onbekende ASN-typecodes gevonden en als 'overig' gelabeld: "
            + ", ".join(sorted(unknown_codes))
        )
    return result


def _cell(row: list[str], index: dict[str, int], name: str) -> str | None:
    position = index.get(name)
    if position is None or position >= len(row):
        return None
    return row[position]


def _raw_dict(row: list[str], index: dict[str, int]) -> dict:
    raw = {}
    for name in COLUMNS:
        value = clean_text(_cell(row, index, name))
        if value is not None:
            raw[name] = value
    return raw


def _parse_row(
    row: list[str], index: dict[str, int], row_number: int, unknown_codes: set[str]
) -> ParsedTransaction | None:
    iban = normalize_iban(_cell(row, index, "Je rekening"))
    booking_date = parse_date(_cell(row, index, "Datum"))
    amount_raw = _cell(row, index, "Bedrag bij / af")

    if not iban and booking_date is None and not clean_text(amount_raw):
        return None

    if not iban:
        raise ValueError("'Je rekening' ontbreekt")
    if booking_date is None:
        raise ValueError("Datum ontbreekt of is onleesbaar")

    amount = parse_decimal(amount_raw, decimal_sep=DECIMAL_SEP)
    if amount is None:
        raise ValueError("'Bedrag bij / af' ontbreekt")

    type_code = (clean_text(_cell(row, index, "Type")) or "").upper() or None
    if type_code and type_code not in KNOWN_TYPE_CODES:
        unknown_codes.add(type_code)
    payment_method = KNOWN_TYPE_CODES.get(type_code or "", type_code)

    description = clean_text(_cell(row, index, "Omschrijving")) or ""
    return ParsedTransaction(
        account_iban=iban,
        bank=BANK,
        booking_date=booking_date,
        value_date=parse_date(_cell(row, index, "Valutadatum")),
        amount=amount,
        currency=(clean_text(_cell(row, index, "Valuta")) or "EUR")[:3].upper(),
        balance_before=parse_decimal(
            _cell(row, index, "Saldo voor boeking"), decimal_sep=DECIMAL_SEP
        ),
        counterparty_iban=normalize_iban(_cell(row, index, "Van / naar")),
        counterparty_name=clean_text(_cell(row, index, "Naam")),
        description=description,
        payment_method=payment_method,
        source_code=type_code,
        reference=clean_text(_cell(row, index, "Betalingskenmerk")),
        statement_number=clean_text(_cell(row, index, "Afschriftnummer")),
        source_type=SourceType.asn_csv,
        raw=_raw_dict(row, index),
        source_row=row_number,
    )
