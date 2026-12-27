import datetime as dt
from decimal import Decimal

import pytest

from app.parsers.normalize import (
    ParseError,
    bank_from_iban,
    clean_text,
    is_valid_iban,
    merchant_group_key,
    merchant_key,
    normalize_iban,
    parse_date,
    parse_decimal,
    payment_kind,
)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("180.25", "180.25"),  # KNAB: dot decimal
        ("-95,15", "-95.15"),  # ASN: comma decimal
        ("310,40", "310.40"),
        ("1.234,56", "1234.56"),  # NL thousands + comma decimal
        ("1,234.56", "1234.56"),  # EN thousands + dot decimal
        ("1.234", "1234"),  # single dot, 3 digits -> thousands
        ("12,34-", "-12.34"),  # trailing sign
        ("€ 45,00", "45.00"),
        ("0", "0.00"),
    ],
)
def test_parse_decimal_variants(raw, expected):
    assert parse_decimal(raw) == Decimal(expected)


def test_parse_decimal_forced_separator():
    # ASN is parsed with an explicit separator so nothing is left to a heuristic.
    assert parse_decimal("1.234", decimal_sep=",") == Decimal("1234.00")
    assert parse_decimal("95,150", decimal_sep=",") == Decimal("95.15")


def test_parse_decimal_rejects_text():
    with pytest.raises(ParseError):
        parse_decimal("n.v.t.")


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("27-02-2026", dt.date(2026, 2, 27)),
        ("05-06-2026", dt.date(2026, 6, 5)),
        ("2026-06-05", dt.date(2026, 6, 5)),
        ("05/06/2026", dt.date(2026, 6, 5)),
        (dt.date(2026, 6, 5), dt.date(2026, 6, 5)),
        (46178, dt.date(2026, 6, 5)),  # Excel serial
    ],
)
def test_parse_date_variants(raw, expected):
    assert parse_date(raw) == expected


def test_parse_date_is_day_first():
    # Both exports use DD-MM-YYYY; 05-06 must never be read as 6 May.
    assert parse_date("05-06-2026").month == 6


def test_iban_handling():
    assert normalize_iban(" nl43 knab 0000000101 ") == "NL43KNAB0000000101"
    assert normalize_iban("") is None
    assert is_valid_iban("NL43KNAB0000000101")
    assert not is_valid_iban("NL99KNAB0000000101")
    assert bank_from_iban("NL10ASNB0000000303") == "ASN"
    assert bank_from_iban("NL43KNAB0000000101") == "KNAB"


def test_payment_kind_is_defensive():
    assert payment_kind("Periodieke incasso") == "incasso"
    assert payment_kind("BEA") == "pin"
    # Unknown values must not raise; they bucket as "overig".
    assert payment_kind("Toekomstige betaalwijze") == "overig"
    assert payment_kind(None) == "overig"


def test_merchant_key_strips_card_noise():
    # Dates, times, card sequence numbers and store numbers are all stripped.
    assert (
        merchant_key(None, "ALDI 1234 AMSTERDAM 05-06-2026 11:24 Pasvolgnr 004") == "aldi amsterdam"
    )
    assert merchant_key("Zorgplus Zorgverzekeraar N.V.", "iets") == "zorgplus zorgverzekeraar n v"


def test_merchant_group_key_joins_branches_of_one_chain():
    amsterdam = merchant_group_key(None, "ALDI 1234 AMSTERDAM 05-06-2026 11:24 Pasvolgnr 004")
    utrecht = merchant_group_key(None, "ALDI 5678 UTRECHT 09-07-2026 18:02 Pasvolgnr 004")
    assert amsterdam == utrecht == "aldi"
    # A counterparty name is specific enough to keep in full.
    assert merchant_group_key("Werkgever B.V.", "Salaris") == "werkgever b v"


def test_clean_text_collapses_whitespace():
    assert clean_text("  a  b \n c ") == "a b c"
    assert clean_text("") is None


def test_merchant_key_handles_the_real_asn_card_format():
    """ASN writes "MERCHANT >CITY date time KVnnn ref MCC:nnnn" for card payments."""
    description = "AH- Piet Buurman 1234  >VOORBEELD 3.02.2026 10U15 KV001 AB12C3 MCC:5411"
    assert merchant_key(None, description) == "ah piet buurman"

    # Same shop, another visit: date, time and reference differ, the key does not.
    other = "AH- Piet Buurman 1234  >VOORBEELD14.02.2026  9U05 KV001 ZZ99Z9 MCC:5411"
    assert merchant_key(None, other) == merchant_key(None, description)


def test_merchant_group_key_strips_payment_processor_prefixes():
    # A processor tag says who handled the payment, not where you shopped.
    assert merchant_group_key(None, "BCK*SHELL DORPSWEG    >DORPSTAD NL 3.02.2026 9U15") == "shell"
    assert merchant_group_key(None, "SHELL STATION ZUID    >DORPSTAD 4.02.2026 12U00") == "shell"
    assert merchant_group_key(None, "CCV*Kaas & Zo         >DORPSTAD 5.02.2026 12U30") == "kaas"


def test_merchant_group_key_keeps_a_short_leading_word_together_with_the_next():
    # "A." or "DE" on its own identifies nothing.
    assert (
        merchant_group_key(None, "A. Voorbeeld B.V.     >DORPSTAD 6.02.2026 13U00") == "a voorbeeld"
    )
    assert merchant_group_key(None, "DE LINDE DORPSTAD     >DORPSTAD 7.02.2026 14U00") == "de linde"
    assert merchant_group_key(None, "ALDI ABC012 DORPSTAD  >DORPSTAD 8.02.2026 11U00") == "aldi"


def test_merchant_group_key_never_shortens_a_person_name():
    # Shortening these would file two different people under one merchant.
    assert merchant_group_key("Jan Jansen", None) != merchant_group_key("Jan de Vries", None)
