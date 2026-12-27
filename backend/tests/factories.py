"""Builders that produce byte payloads in the exact documented source structures."""

from __future__ import annotations

import io
import re
import zipfile
from decimal import Decimal

from openpyxl import Workbook

from app.parsers import asn, knab, sheets

KNAB_ROWS = [
    # Rekeningnummer, Transactiedatum, Valutacode, CreditDebet, Bedrag,
    # Tegenrekeningnummer, Tegenrekeninghouder, Valutadatum, Betaalwijze, Omschrijving,
    # Type betaling, Machtigingsnummer, Incassant ID, Adres, Referentie, Boekdatum
    [
        "NL43KNAB0000000101",
        "27-02-2026",
        "EUR",
        "D",
        "180.25",
        "NL86INGB0000000606",
        "Zorgplus Zorgverzekeraar N.V.",
        "27-02-2026",
        "Periodieke incasso",
        "Zorgpremie februari 2026 kenmerk 88123",
        "",
        "M0012345",
        "NL00ZZZ000000010000",
        "",
        "KNB-2026-0001",
        "27-02-2026",
    ],
    [
        "NL43KNAB0000000101",
        "28-02-2026",
        "EUR",
        "D",
        "52.47",
        "",
        "",
        "28-02-2026",
        "Betaalautomaat",
        "ALDI 1234 AMSTERDAM 28-02-2026 14:02 Pasvolgnr 003",
        "",
        "",
        "",
        "",
        "KNB-2026-0002",
        "28-02-2026",
    ],
    [
        "NL43KNAB0000000101",
        "01-03-2026",
        "EUR",
        "C",
        "2750.00",
        "NL02ABNA0123456789",
        "Werkgever B.V.",
        "01-03-2026",
        "Overboeking",
        "Salaris maart 2026",
        "",
        "",
        "",
        "",
        "KNB-2026-0003",
        "01-03-2026",
    ],
]

ASN_ROWS = [
    # Datum;Je rekening;Van / naar;Naam;Adres;Postcode;Woonplaats;Valuta saldo;
    # Saldo voor boeking;Valuta;Bedrag bij / af;Verwerkingsdatum;Valutadatum;Code;
    # Type;Volgnummer;Betalingskenmerk;Omschrijving;Afschriftnummer
    [
        "05-06-2026",
        "NL10ASNB0000000303",
        "",
        "",
        "",
        "",
        "",
        "EUR",
        "310,40",
        "EUR",
        "-95,15",
        "05-06-2026",
        "05-06-2026",
        "7917",
        "BEA",
        "000123",
        "",
        "HORNBACH AMSTERDAM 05-06-2026 11:24 Pasvolgnr 004",
        "12",
    ],
    [
        "06-06-2026",
        "NL10ASNB0000000303",
        "NL86INGB0000000606",
        "Zorgplus Zorgverzekeraar N.V.",
        "",
        "",
        "",
        "EUR",
        "215,25",
        "EUR",
        "-180,30",
        "06-06-2026",
        "06-06-2026",
        "8010",
        "EIC",
        "000124",
        "5001234567",
        "Zorgpremie juni 2026",
        "12",
    ],
    [
        "07-06-2026",
        "NL10ASNB0000000303",
        "NL86ASNB0000000002",
        "J Jansen",
        "",
        "",
        "",
        "EUR",
        "34,95",
        "EUR",
        "-250,00",
        "07-06-2026",
        "07-06-2026",
        "9000",
        "NGI",
        "000125",
        "",
        "Overboeking naar spaarrekening",
        "12",
    ],
    [
        "08-06-2026",
        "NL10ASNB0000000303",
        "",
        "",
        "",
        "",
        "",
        "EUR",
        "-215,05",
        "EUR",
        "1,05",
        "08-06-2026",
        "08-06-2026",
        "9500",
        "ZZZ",
        "000126",
        "",
        "Onbekende toekomstige transactiesoort",
        "12",
    ],
]

SHEETS_ROWS = [
    # Account, Date, Currency Code, Debit/credit, Amount (EUR),
    # Counterparty account number, Counterparty name, Value date, Transaction type,
    # Description, Tag
    [
        "NL43KNAB0000000101",
        "02-01-2024",
        "EUR",
        "D",
        "61,30",
        "",
        "",
        "02-01-2024",
        "Betaalautomaat",
        "ALDI 1234 AMSTERDAM",
        "Boodschappen",
    ],
    [
        "NL43KNAB0000000101",
        "03-01-2024",
        "EUR",
        "D",
        "1250,00",
        "NL02RABO0123456789",
        "Hypotheekverstrekker",
        "03-01-2024",
        "Periodieke incasso",
        "Hypotheek januari",
        "Hypotheek",
    ],
    [
        "NL43KNAB0000000101",
        "25-01-2024",
        "EUR",
        "C",
        "2600,00",
        "NL02ABNA0123456789",
        "Werkgever B.V.",
        "25-01-2024",
        "Overboeking",
        "Salaris januari",
        "Inkomen",
    ],
]


def knab_xlsx(rows: list[list] | None = None, sheet_name: str = knab.SHEET_NAME) -> bytes:
    """KNAB export as a spreadsheet with the documented header row."""
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = sheet_name
    sheet.append(knab.COLUMNS)
    for row in rows if rows is not None else KNAB_ROWS:
        sheet.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def knab_csv(
    rows: list[list] | None = None,
    *,
    banner: bool = True,
    trailing_delimiter: bool = True,
    decimal_sep: str = ",",
) -> bytes:
    """KNAB's CSV export: a ``KNAB EXPORT`` banner line, then the header row.

    Unlike the .xls it writes comma decimals, trims trailing zeros ("1,5") and ends
    every line with a delimiter, so a data row has one field more than the header.
    """
    suffix = ";" if trailing_delimiter else ""
    lines = []
    if banner:
        lines.append("KNAB EXPORT" + ";" * len(knab.COLUMNS))
    lines.append(";".join(knab.COLUMNS) + suffix)
    for row in rows if rows is not None else KNAB_ROWS:
        cells = list(row)
        cells[4] = str(cells[4]).replace(".", decimal_sep)
        lines.append(";".join(str(cell) for cell in cells) + suffix)
    return ("\r\n".join(lines) + "\r\n").encode("utf-8-sig")


# A KNAB savings account has a plain account number instead of an IBAN.
KNAB_SAVINGS_ROWS = [
    [
        "12345678",
        "10-02-2026",
        "EUR",
        "C",
        "312.85",
        "NL32KNAB0000000202",
        "J. Jansen",
        "10-02-2026",
        "Ontvangen betaling",
        "",
        "",
        "",
        "",
        "",
        "VOORBEELDREF0001",
        "10-02-2026",
    ],
]


def knab_html(rows: list[list] | None = None) -> bytes:
    """Some bank downloads carry an .xls extension but contain an HTML table."""
    body = ["<html><body><table>"]
    body.append("<tr>" + "".join(f"<th>{name}</th>" for name in knab.COLUMNS) + "</tr>")
    for row in rows if rows is not None else KNAB_ROWS:
        body.append("<tr>" + "".join(f"<td>{cell}</td>" for cell in row) + "</tr>")
    body.append("</table></body></html>")
    return "".join(body).encode("utf-8")


def asn_csv(rows: list[list] | None = None, with_header: bool = False) -> bytes:
    """ASN export: semicolon separated, UTF-8, CRLF line endings."""
    lines = []
    if with_header:
        lines.append(";".join(asn.COLUMNS))
    for row in rows if rows is not None else ASN_ROWS:
        lines.append(";".join(str(cell) for cell in row))
    return ("\r\n".join(lines) + "\r\n").encode("utf-8")


def asn_zip(files: dict[str, bytes] | None = None) -> bytes:
    """The ASN download bundles one CSV per account in a zip."""
    files = files or {
        "NL10ASNB0000000303-20260608T101500.csv": asn_csv(),
        "NL86ASNB0000000002-20260608T101500.csv": asn_csv(
            [
                [
                    "07-06-2026",
                    "NL86ASNB0000000002",
                    "NL10ASNB0000000303",
                    "J Jansen",
                    "",
                    "",
                    "",
                    "EUR",
                    "5000,00",
                    "EUR",
                    "250,00",
                    "07-06-2026",
                    "07-06-2026",
                    "9000",
                    "NGI",
                    "000125",
                    "",
                    "Overboeking van betaalrekening",
                    "12",
                ]
            ]
        ),
    }
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in files.items():
            archive.writestr(name, data)
    return buffer.getvalue()


def administratie_xlsx(rows: list[list] | None = None) -> bytes:
    """The whole Google Sheets administration: the entry tab among the other tabs."""
    workbook = Workbook()
    overview = workbook.active
    overview.title = "Overzicht Financien"
    overview.append(["Categorie", "jan", "feb", "mrt"])
    overview.append(["Boodschappen", 400, 400, 400])

    settings = workbook.create_sheet("Settings")
    settings.append(["Categorieen"])
    for name in ["Boodschappen", "Hypotheek", "Inkomen"]:
        settings.append([name])

    entry = workbook.create_sheet(sheets.SHEET_NAME)
    entry.append(sheets.COLUMNS)
    for row in rows if rows is not None else SHEETS_ROWS:
        entry.append(row)

    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def sheets_csv(rows: list[list] | None = None) -> bytes:
    lines = [",".join(f'"{name}"' for name in sheets.COLUMNS)]
    for row in rows if rows is not None else SHEETS_ROWS:
        lines.append(",".join(f'"{cell}"' for cell in row))
    return ("\n".join(lines) + "\n").encode("utf-8")


# ------------------------------------------------------------------- ICS (PDF)
# A settlement first (what cleared last month's balance), then two purchases -
# the shape every real statement has.
ICS_ROWS = [
    "26 aug. 26 aug. GEINCASSEERD VORIG SALDO 41,25 Bij",
    "25 aug. 26 aug. TESTWINKEL.NL INTERNET NL 13,99 Af",
    "30 aug. 31 aug. VOORBEELDSHOP EXAMPLE CITY DE 22,00 Af",
]

_ICS_ROW_TAIL = re.compile(r"([\d.,]+)\s+(Af|Bij)\s*$")


def _nl(amount: Decimal) -> str:
    """Dutch amount formatting, as the statement prints it: 1.234,56."""
    whole, _, cents = f"{amount:.2f}".partition(".")
    grouped = f"{int(whole):,}".replace(",", ".")
    return f"{grouped},{cents}"


def _amount_cell(amount: Decimal, direction: str) -> str:
    """One cell of the summary block, exactly as ICS prints it.

    A zero carries no direction - nothing is owed either way - so it appears bare,
    as "€ 0,00". Verified on three real statements; a parser that assumes every
    amount is followed by Af or Bij silently skips the whole block on those.
    """
    return f"€ {_nl(amount)}" if amount == 0 else f"€ {_nl(amount)} {direction}"


def ics_pdf(
    *,
    statement_date: str = "20 september 2026",
    klantnummer: str = "12345678901",
    rows: list[str] | None = None,
    previous_balance: str = "41,25",
    printed_totals: tuple[str, str] | None = None,
) -> bytes:
    """A synthetic ICS credit-card statement - fictional numbers and merchants.

    Built line-by-line to match what pdfplumber's ``extract_text()`` (no
    ``layout=True``, see app/parsers/ics.py) produces from the real thing, control
    totals included. Those totals are derived from ``rows`` so the statement
    cross-foots by construction, the way a real one does; ``printed_totals``
    ``(credits, debits)`` overrides them to forge an inconsistent statement and
    prove the parser notices.
    """
    from reportlab.pdfgen import canvas

    rows = ICS_ROWS if rows is None else rows
    credits, debits = Decimal("0"), Decimal("0")
    for row in rows:
        tail = _ICS_ROW_TAIL.search(row)
        if tail is None:
            continue
        value = Decimal(tail.group(1).replace(".", "").replace(",", "."))
        if tail.group(2) == "Bij":
            credits += value
        else:
            debits += value

    opening = Decimal(previous_balance.replace(".", "").replace(",", "."))
    closing = opening - credits + debits
    shown_credits = f"€ {printed_totals[0]} Bij" if printed_totals else _amount_cell(credits, "Bij")
    shown_debits = f"€ {printed_totals[1]} Af" if printed_totals else _amount_cell(debits, "Af")

    lines = [
        "International Card Services BV",
        "Datum ICS-klantnummer Volgnummer Bladnummer",
        f"{statement_date} {klantnummer} 1 1 van 1",
        "Vorig openstaand saldo Totaal ontvangen betalingen Totaal nieuwe uitgaven "
        "Nieuw openstaand saldo",
        f"{_amount_cell(opening, 'Af')} {shown_credits} "
        f"{shown_debits} {_amount_cell(closing, 'Af')}",
        "Datum Datum Omschrijving Bedrag in Bedrag",
        "transactie boeking vreemde valuta in euro's",
        *rows,
        "",
        f"Het totale saldo ad € {_nl(closing)} zal omstreeks 25 september 2026 "
        "van uw bankrekening NL00TEST0000000000 met machtigingsnummer",
        "E000000000001 worden geincasseerd.",
    ]
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(600, 800))
    y = 750
    for line in lines:
        if line:
            pdf.drawString(50, y, line)
        y -= 14
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()
