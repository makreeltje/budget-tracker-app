import datetime as dt
import io
from decimal import Decimal

import pytest

from app.models import SourceType
from app.parsers import asn, detect, ics, knab, sheets
from app.parsers.base import UnsupportedFileError
from tests import factories


# ------------------------------------------------------------------ KNAB
def test_knab_parses_documented_columns():
    result = knab.parse(factories.knab_xlsx(), "Knab_Transactieoverzicht.xls")
    assert result.source_type is SourceType.knab_xls
    assert not result.errors
    assert len(result.transactions) == 3

    incasso, pin, salary = result.transactions
    assert incasso.account_iban == "NL43KNAB0000000101"
    assert incasso.booking_date == dt.date(2026, 2, 27)
    assert incasso.amount == Decimal("-180.25")  # D -> negative
    assert incasso.counterparty_name == "Zorgplus Zorgverzekeraar N.V."
    assert incasso.creditor_id == "NL00ZZZ000000010000"
    assert incasso.payment_method == "Periodieke incasso"

    assert pin.counterparty_iban is None  # empty for card transactions
    assert pin.amount == Decimal("-52.47")

    assert salary.amount == Decimal("2750.00")  # C -> positive


def test_knab_reads_html_disguised_as_xls():
    result = knab.parse(factories.knab_html(), "export.xls")
    assert len(result.transactions) == 3
    assert result.transactions[0].amount == Decimal("-180.25")


def test_knab_row_with_unusable_direction_is_reported_not_guessed():
    rows = [list(factories.KNAB_ROWS[0])]
    rows[0][3] = "?"  # CreditDebet
    result = knab.parse(factories.knab_xlsx(rows))
    assert not result.transactions
    assert "CreditDebet" in result.errors[0].message


def test_knab_falls_back_to_first_sheet_when_named_sheet_is_absent():
    result = knab.parse(factories.knab_xlsx(sheet_name="Blad1"))
    assert len(result.transactions) == 3


# ------------------------------------------------------------------- ASN
def test_asn_parses_headerless_export():
    result = asn.parse(factories.asn_csv(), "NL10ASNB0000000303-20260608T101500.csv")
    assert result.source_type is SourceType.asn_csv
    assert not result.errors
    assert len(result.transactions) == 4

    card, direct_debit, internal, unknown = result.transactions
    assert card.account_iban == "NL10ASNB0000000303"
    assert card.booking_date == dt.date(2026, 6, 5)
    assert card.amount == Decimal("-95.15")  # comma decimal, sign preserved
    assert card.balance_before == Decimal("310.40")
    assert card.source_code == "BEA"
    assert card.payment_method == "pinbetaling"
    assert card.statement_number == "12"

    assert direct_debit.counterparty_name == "Zorgplus Zorgverzekeraar N.V."
    assert direct_debit.reference == "5001234567"
    assert internal.source_code == "NGI"
    assert unknown.amount == Decimal("1.05")


def test_asn_unknown_type_code_warns_instead_of_failing():
    result = asn.parse(factories.asn_csv())
    assert any("ZZZ" in warning for warning in result.warnings)
    assert result.transactions[3].source_code == "ZZZ"


def test_asn_accepts_an_export_that_does_carry_headers():
    with_header = asn.parse(factories.asn_csv(with_header=True))
    without = asn.parse(factories.asn_csv())
    assert [t.amount for t in with_header.transactions] == [t.amount for t in without.transactions]


def test_asn_reports_bad_row_without_losing_the_rest():
    rows = [list(row) for row in factories.ASN_ROWS]
    rows[1][0] = "geen datum"
    result = asn.parse(factories.asn_csv(rows))
    assert len(result.transactions) == 3
    assert len(result.errors) == 1
    assert result.errors[0].row == 2


# ---------------------------------------------------------------- Sheets
def test_sheets_migration_keeps_the_tag_as_category_hint():
    result = sheets.parse(factories.sheets_csv(), "Invoer BANK.csv")
    assert result.source_type is SourceType.sheets_invoer_bank
    assert [t.category_hint for t in result.transactions] == [
        "Boodschappen",
        "Hypotheek",
        "Inkomen",
    ]
    assert result.transactions[0].amount == Decimal("-61.30")
    assert result.transactions[2].amount == Decimal("2600.00")
    assert result.transactions[0].bank == "KNAB"


# --------------------------------------------------------------- detection
@pytest.mark.parametrize(
    ("payload", "expected"),
    [
        (factories.knab_xlsx(), SourceType.knab_xls),
        (factories.knab_html(), SourceType.knab_xls),
        (factories.asn_csv(), SourceType.asn_csv),
        (factories.asn_csv(with_header=True), SourceType.asn_csv),
        (factories.sheets_csv(), SourceType.sheets_invoer_bank),
    ],
)
def test_detection_uses_structure_not_filename(payload, expected):
    # Deliberately misleading filenames: detection must ignore them.
    assert detect.detect(payload, "misleidende-naam.txt") is expected


def test_detection_rejects_unknown_structure_with_a_helpful_message():
    with pytest.raises(UnsupportedFileError) as excinfo:
        detect.detect(b"kolom_a;kolom_b;kolom_c\r\n1;2;3\r\n", "raar.csv")
    assert "Onbekende bestandsstructuur" in str(excinfo.value)


def test_zip_archive_is_recognised_and_expanded():
    payload = factories.asn_zip()
    assert detect.is_zip_archive(payload)
    members = detect.iter_archive(payload)
    assert len(members) == 2
    assert all(name.endswith(".csv") for name, _ in members)


def test_xlsx_is_not_mistaken_for_an_archive():
    assert not detect.is_zip_archive(factories.knab_xlsx())


# ------------------------------------------------------- KNAB, CSV container
def test_knab_csv_parses_identically_to_the_spreadsheet():
    """KNAB ships the same 16 columns as .xls and as .csv; both must agree exactly."""
    from_sheet = knab.parse(factories.knab_xlsx())
    from_csv = knab.parse(factories.knab_csv())

    assert [t.amount for t in from_csv.transactions] == [t.amount for t in from_sheet.transactions]
    assert [t.booking_date for t in from_csv.transactions] == [
        t.booking_date for t in from_sheet.transactions
    ]
    assert [t.counterparty_name for t in from_csv.transactions] == [
        t.counterparty_name for t in from_sheet.transactions
    ]


def test_knab_csv_banner_line_and_trailing_delimiter_are_tolerated():
    result = knab.parse(factories.knab_csv(banner=True, trailing_delimiter=True))
    assert len(result.transactions) == 3
    assert not result.errors
    assert result.transactions[0].amount == Decimal("-180.25")

    # The savings-account export has no banner line.
    plain = knab.parse(factories.knab_csv(banner=False, trailing_delimiter=False))
    assert len(plain.transactions) == 3


def test_knab_csv_uses_comma_decimals_and_trims_trailing_zeroes():
    rows = [list(factories.KNAB_ROWS[1])]
    rows[0][4] = "1,5"
    result = knab.parse(factories.knab_csv(rows, decimal_sep=","))
    assert result.transactions[0].amount == Decimal("-1.50")


def test_knab_savings_account_without_an_iban_is_accepted():
    """Savings accounts are numbered, not IBANs; the bank still comes out as KNAB."""
    result = knab.parse(factories.knab_csv(factories.KNAB_SAVINGS_ROWS))
    transaction = result.transactions[0]
    assert transaction.account_iban == "12345678"
    assert transaction.bank == "KNAB"
    assert transaction.amount == Decimal("312.85")


def test_knab_csv_is_detected_as_knab_not_as_asn():
    assert detect.detect(factories.knab_csv(), "export.csv") is SourceType.knab_xls


def test_periodieke_overboeking_is_a_known_payment_method():
    from app.parsers.normalize import payment_kind

    assert payment_kind("Periodieke overboeking") == "overboeking"


# ------------------------------------------------- ASN, decimal separator + codes
def test_asn_accepts_dot_decimals_as_documented_by_asn_itself():
    """ASN's own file description writes "238.45"; the exports seen use "238,45".

    Reading a dot file with a forced comma separator would turn 238.45 into 23845, so
    the separator has to be inferred rather than assumed.
    """
    rows = [list(row) for row in factories.ASN_ROWS[:1]]
    rows[0][8] = "310.40"
    rows[0][10] = "-95.15"
    result = asn.parse(factories.asn_csv(rows))
    assert result.transactions[0].amount == Decimal("-95.15")
    assert result.transactions[0].balance_before == Decimal("310.40")


@pytest.mark.parametrize(
    ("code", "expected"),
    [
        ("POV", "periodieke overboeking"),
        ("IDE", "iDEAL"),
        ("BVZ", "betaalverzoek"),
        ("IOI", "directe overboeking"),
        ("IOS", "directe overboeking"),
        ("GEA", "geldopname"),
    ],
)
def test_asn_type_codes_seen_in_real_exports_are_known(code, expected):
    rows = [list(factories.ASN_ROWS[0])]
    rows[0][14] = code
    result = asn.parse(factories.asn_csv(rows))
    assert result.transactions[0].payment_method == expected
    assert not result.warnings  # a known code must not be reported as unknown


# ------------------------------------------- whole Google Sheets workbook at once
def test_the_entry_tab_is_found_inside_the_whole_administration_workbook():
    """Uploading the complete spreadsheet must work, not just an export of one tab.

    "Invoer BANK" is not the first tab - the yearly overview is - so picking sheet one
    would land on the wrong data.
    """
    payload = factories.administratie_xlsx()
    assert detect.detect(payload, "Administratie.xlsx") is SourceType.sheets_invoer_bank

    result = detect.parse(payload, "Administratie.xlsx")
    assert len(result.transactions) == 3
    assert [t.category_hint for t in result.transactions] == [
        "Boodschappen",
        "Hypotheek",
        "Inkomen",
    ]


def test_a_renamed_entry_tab_is_still_found_by_its_columns():
    from openpyxl import load_workbook

    payload = factories.administratie_xlsx()
    book = load_workbook(io.BytesIO(payload))
    book["Invoer BANK"].title = "Invoer bank 2024-2026"
    buffer = io.BytesIO()
    book.save(buffer)

    result = detect.parse(buffer.getvalue(), "Administratie.xlsx")
    assert len(result.transactions) == 3


# --------------------------------------------------------------------- ICS (PDF)
def test_ics_parses_every_row_including_the_settlement():
    """The settlement is a row like any other.

    Skipping it (as an earlier version did, reasoning that it "is not a purchase")
    is what left the card short by every payment that ever cleared it - the card
    then only ever goes down and never returns to zero.
    """
    result = ics.parse(factories.ics_pdf(), "afschrift.pdf")
    assert result.source_type is SourceType.ics_pdf
    assert not result.errors
    assert len(result.transactions) == 3

    settlement, first, second = result.transactions
    assert settlement.amount == Decimal("41.25")  # "Bij" -> positive
    assert "GEINCASSEERD VORIG SALDO" in settlement.description

    assert first.account_iban == "ICS12345678901"
    assert first.bank == "ICS"
    assert first.booking_date == dt.date(2026, 8, 25)
    assert first.value_date == dt.date(2026, 8, 26)
    assert first.amount == Decimal("-13.99")
    assert "TESTWINKEL.NL" in first.description
    assert second.amount == Decimal("-22.00")


def test_ics_cross_foots_against_the_statements_own_printed_totals():
    """The statement prints what it should add up to; a consistent one is silent."""
    result = ics.parse(factories.ics_pdf(), "afschrift.pdf")
    assert result.warnings == []


def test_ics_warns_when_the_rows_do_not_match_the_printed_totals():
    """The check that would have caught the skipped settlement on the first import."""
    result = ics.parse(factories.ics_pdf(printed_totals=("99,00", "35,99")), "afschrift.pdf")
    assert any("Telt niet op tegen het afschrift zelf" in w for w in result.warnings)


def test_ics_detect_routes_to_the_ics_parser():
    payload = factories.ics_pdf()
    assert detect.detect(payload, "afschrift.pdf") is SourceType.ics_pdf
    result = detect.parse(payload, "afschrift.pdf")
    assert len(result.transactions) == 3


def test_ics_rejects_an_unrelated_pdf():
    from reportlab.pdfgen import canvas

    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    pdf.drawString(50, 750, "Just some other document")
    pdf.save()

    with pytest.raises(UnsupportedFileError):
        detect.detect(buffer.getvalue(), "iets-anders.pdf")


def test_ics_infers_the_year_from_the_statement_date_including_the_rollover():
    """A row only carries day+month. A statement dated in January can list a
    December purchase from the year before - the statement's own month is the only
    signal available to place it in the right year."""
    rows = [
        "28 dec. 29 dec. WINTERSHOP NL 9,99 Af",
        "02 jan. 03 jan. NIEUWJAARSSHOP NL 5,00 Af",
    ]
    result = ics.parse(
        factories.ics_pdf(statement_date="15 januari 2027", rows=rows), "afschrift.pdf"
    )
    assert not result.errors
    december, january = result.transactions
    assert december.booking_date == dt.date(2026, 12, 28)
    assert january.booking_date == dt.date(2027, 1, 2)


def test_ics_cross_foots_a_statement_whose_totals_contain_a_bare_zero():
    """A card's first month: nothing carried in, nothing collected yet.

    ICS prints those zeros without an Af/Bij suffix - a zero is owed in neither
    direction - and a pattern that expects one on every amount silently skips the
    whole summary block. Three of 24 real statements look like this.
    """
    rows = ["25 aug. 26 aug. TESTWINKEL.NL INTERNET NL 13,99 Af"]
    result = ics.parse(factories.ics_pdf(rows=rows, previous_balance="0,00"))
    assert result.warnings == []
    assert [t.amount for t in result.transactions] == [Decimal("-13.99")]
