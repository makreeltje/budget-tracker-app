"""ICS (International Card Services) credit-card statement, PDF.

ICS has no CSV/Excel export - only a PDF statement. Validated against a real
statement (single page, one card, no foreign-currency line): the text is
extractable, not scanned, and each purchase is one line:

    25 aug. 26 aug. TESTWINKEL.NL INTERNET NL 13,99 Af

(transaction date, booking date, description/city/country run together, amount,
direction). The description is kept as one string rather than split into
merchant/city/country - the whitespace between those columns in the extracted
text is not reliably a column boundary, it depends on character widths in the
source PDF, so splitting on it would be a guess dressed up as structure.

Extraction deliberately uses ``page.extract_text()`` **without** ``layout=True``.
On the real sample, ``layout=True`` corrupted one line into unreadable character
soup: the statement's tear-off section repeats a sentence at two almost-identical
coordinates, and pdfplumber's layout grid interleaves the two overlapping runs
character-by-character (confirmed with ``extract_words()``: two words landing
within a fraction of a point of each other). Without ``layout=True`` that one
line still comes out corrupt, but it simply fails to match any of the regexes
below and is skipped - the clean second occurrence further down the page is
what gets matched instead.

Every row is imported, credits included. ``GEINCASSEERD VORIG SALDO`` is the
settlement that clears the previous statement's balance; it is emphatically not
income, but it is also not nothing - leaving it out is what makes a card drift
away from zero forever instead of returning there every month. It is paired with
the matching bank-side collection and both sides marked as an internal transfer
(see ``refresh_ics_collections`` in ``app.services.import_service``).
"""

from __future__ import annotations

import datetime as dt
import io
import re
from decimal import Decimal

import pdfplumber

from app.models import SourceType
from app.parsers.base import ParsedTransaction, ParseResult, RowError, UnsupportedFileError
from app.parsers.normalize import ParseError, parse_decimal

BANK = "ICS"

_MONTHS = {
    "jan": 1,
    "feb": 2,
    "mrt": 3,
    "apr": 4,
    "mei": 5,
    "jun": 6,
    "jul": 7,
    "aug": 8,
    "sep": 9,
    "okt": 10,
    "nov": 11,
    "dec": 12,
}
_MONTHS_LONG = {
    "januari": 1,
    "februari": 2,
    "maart": 3,
    "april": 4,
    "mei": 5,
    "juni": 6,
    "juli": 7,
    "augustus": 8,
    "september": 9,
    "oktober": 10,
    "november": 11,
    "december": 12,
}

# Statement header: "Datum ICS-klantnummer Volgnummer Bladnummer" followed by
# "20 september 2026 12345678901 7 1 van 1" (pdfplumber keeps this on one line).
_HEADER_RE = re.compile(r"(\d{1,2}\s+\w+\s+\d{4})\s+(\d{6,15})\s+(\d+)\s+(\d+\s+van\s+\d+)")

# One transaction row. The foreign-currency group is written defensively per the
# document's own column layout ("Bedrag in vreemde valuta") but is UNTESTED - the
# real sample statement has no foreign-currency purchase to validate it against.
_ROW_RE = re.compile(
    r"^(\d{1,2})\s+(\w+\.?)\s+(\d{1,2})\s+(\w+\.?)\s+(.+?)\s+"
    r"(?:([\d.,]+)\s+([A-Z]{3})\s+)?"
    r"([\d.,]+)\s+(Af|Bij)\s*$"
)

# The statement carries its own checksum, printed above the rows: a line naming
# "Vorig openstaand saldo / Totaal ontvangen betalingen / Totaal nieuwe uitgaven /
# Nieuw openstaand saldo", and under it the four amounts, e.g.
#
#   € 41,25 Af  € 41,25 Bij  € 88,40 Af  € 88,40 Af
#
# Cross-footing the parsed rows against those two middle totals is what catches a
# row this parser silently missed or misread. It is not theoretical: skipping the
# "GEINCASSEERD VORIG SALDO" row (an earlier version did, on the reasoning that it
# is "not a purchase") left every card short by exactly the settlement it never
# recorded - measured on two real cards over 24 statements, the accumulated error
# was 2150.40 and 980.15, each to the cent the sum of that card's settlements.
# A cross-foot would have reported it on the very first import.
#
# The direction suffix is optional, and that is not defensive padding: a zero is
# printed bare, as "€ 0,00" with no Af or Bij after it - nothing is owed in either
# direction. Measured on three real statements that a stricter pattern skipped
# entirely (a card's first month, a month with nothing collected, and a closing
# month), each of which has a 0,00 in one of the four columns.
_TOTALS_HEADER = "Vorig openstaand saldo"
_TOTALS_AMOUNT = re.compile(r"€\s*([\d.,]+)(?:\s+(?:Af|Bij))?")


def looks_like_ics(data: bytes) -> bool:
    """Cheap structural check used by detection, before committing to this parser."""
    try:
        text = read_text(data)
    except Exception:
        return False
    return "International Card Services" in text and "ICS-klantnummer" in text


def read_text(data: bytes) -> str:
    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            return "\n".join(page.extract_text() or "" for page in pdf.pages)
    except Exception as exc:  # pdfplumber raises assorted pdfminer errors on bad input
        raise UnsupportedFileError(f"Kan PDF niet lezen: {exc}") from exc


def _parse_long_date(text: str) -> dt.date | None:
    match = re.match(r"(\d{1,2})\s+(\w+)\s+(\d{4})", text)
    if not match:
        return None
    day, month_name, year = match.groups()
    month = _MONTHS_LONG.get(month_name.lower())
    if month is None:
        return None
    return dt.date(int(year), month, int(day))


def _infer_year(day: int, month: int, statement_date: dt.date) -> dt.date:
    """A row only has day+month, never a year. A statement dated January can carry
    December transactions from the year before - if the row's month is later than
    the statement's own month, it belongs to the previous year."""
    year = statement_date.year
    if month > statement_date.month:
        year -= 1
    return dt.date(year, month, day)


def _month_number(token: str) -> int | None:
    return _MONTHS.get(token.rstrip(".").lower())


def parse(data: bytes, filename: str | None = None) -> ParseResult:
    text = read_text(data)
    result = ParseResult(source_type=SourceType.ics_pdf, filename=filename)

    header = _HEADER_RE.search(text)
    if header is None:
        raise UnsupportedFileError("Geen ICS-afschriftheader gevonden (datum/klantnummer)")
    statement_date = _parse_long_date(header.group(1))
    if statement_date is None:
        raise UnsupportedFileError(f"Afschriftdatum onleesbaar: {header.group(1)!r}")
    klantnummer = header.group(2)
    iban = f"ICS{klantnummer}"

    for row_number, line in enumerate(text.splitlines(), start=1):
        match = _ROW_RE.match(line.strip())
        if match is None:
            continue
        tday, tmonth, bday, bmonth, rest, fx_amount, fx_code, amount_raw, direction = match.groups()
        description = re.sub(r"\s+", " ", rest).strip()
        try:
            transaction = _build_transaction(
                tday,
                tmonth,
                bday,
                bmonth,
                description,
                fx_amount,
                fx_code,
                amount_raw,
                direction,
                statement_date,
                iban,
                row_number,
            )
        except (ParseError, ValueError) as exc:
            result.errors.append(RowError(row=row_number, message=str(exc), raw={"line": line}))
            continue
        result.transactions.append(transaction)

    if not result.transactions and not result.errors:
        result.warnings.append("Geen regels gevonden op dit ICS-afschrift (onbekende opmaak).")
    _cross_foot(text, result)
    return result


def _cross_foot(text: str, result: ParseResult) -> None:
    """Check the parsed rows against the totals the statement prints itself.

    Silence here means the rows add up to what ICS says they should. A warning
    means a row was missed, misread, or double-counted - the one failure mode this
    parser cannot otherwise see, since a missing row leaves no trace of its own.
    """
    # Anchored to the header rather than searched for across the page: four amounts
    # in a row is not a rare enough shape to trust on its own once the direction
    # suffix is optional.
    lines = text.splitlines()
    amounts: list[str] = []
    for index, line in enumerate(lines[:-1]):
        if _TOTALS_HEADER in line:
            amounts = _TOTALS_AMOUNT.findall(lines[index + 1])
            break
    if len(amounts) != 4:
        result.warnings.append(
            "Geen controletotalen op dit afschrift gevonden; de regels zijn niet "
            "tegen de eigen optelling van ICS gecontroleerd."
        )
        return
    # Order on the statement: previous balance, payments received, new spending,
    # new balance. The two middle ones are what the rows have to add up to.
    printed_credits = parse_decimal(amounts[1], decimal_sep=",")
    printed_debits = parse_decimal(amounts[2], decimal_sep=",")
    if printed_credits is None or printed_debits is None:  # pragma: no cover - defensive
        return

    credits = sum((t.amount for t in result.transactions if t.amount > 0), Decimal("0"))
    debits = -sum((t.amount for t in result.transactions if t.amount < 0), Decimal("0"))
    if credits != printed_credits or debits != printed_debits:
        result.warnings.append(
            f"Telt niet op tegen het afschrift zelf: gelezen {debits} uitgaven en "
            f"{credits} ontvangen betalingen, terwijl het afschrift "
            f"{printed_debits} en {printed_credits} vermeldt."
        )


def _build_transaction(
    tday: str,
    tmonth: str,
    bday: str,
    bmonth: str,
    description: str,
    fx_amount: str | None,
    fx_code: str | None,
    amount_raw: str,
    direction: str,
    statement_date: dt.date,
    iban: str,
    row_number: int,
) -> ParsedTransaction:
    t_month = _month_number(tmonth)
    b_month = _month_number(bmonth)
    if t_month is None or b_month is None:
        raise ValueError(f"Onbekende maandafkorting: {tmonth!r}/{bmonth!r}")

    # "Datum transactie" is the first column, the same convention as KNAB's
    # Transactiedatum/ASN's Datum: the earlier, "when it happened" date owns
    # `booking_date`, regardless of what the bank itself calls it.
    booking_date = _infer_year(int(tday), t_month, statement_date)
    value_date = _infer_year(int(bday), b_month, statement_date)

    amount = parse_decimal(amount_raw, decimal_sep=",")
    if amount is None:
        raise ValueError("Bedrag ontbreekt of onleesbaar")
    if direction == "Af":
        amount = -abs(amount)
    elif direction == "Bij":
        amount = abs(amount)
    else:  # pragma: no cover - the regex only ever captures these two
        raise ValueError(f"Onbekende richting: {direction!r}")

    raw: dict = {"line_description": description, "direction": direction}
    if fx_amount and fx_code:
        raw["foreign_amount"] = fx_amount
        raw["foreign_currency"] = fx_code

    return ParsedTransaction(
        account_iban=iban,
        bank=BANK,
        booking_date=booking_date,
        value_date=value_date,
        amount=amount,
        currency="EUR",
        counterparty_name=description,
        description=description,
        payment_method="Creditcard",
        source_type=SourceType.ics_pdf,
        raw=raw,
        source_row=row_number,
    )
