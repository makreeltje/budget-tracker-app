"""Value normalisation shared by every parser.

The two bank exports disagree about almost everything: decimal separator, how the
sign is expressed, which fields exist. Everything here converts a source value into
the single internal representation used by the rest of the app:

* amounts  -> signed ``Decimal`` with 2 decimals, expenses negative
* dates    -> ``datetime.date`` (ISO when serialised)
* text     -> whitespace-collapsed ``str`` or ``None``
"""

from __future__ import annotations

import datetime as dt
import re
import unicodedata
from decimal import Decimal, InvalidOperation

TWOPLACES = Decimal("0.01")

_CURRENCY_CHARS = "€$£   '"
_DATE_FORMATS = (
    "%d-%m-%Y",
    "%d-%m-%y",
    "%d/%m/%Y",
    "%d/%m/%y",
    "%Y-%m-%d",
    "%Y/%m/%d",
    "%d.%m.%Y",
    "%Y%m%d",
)
# Excel stores dates as days since 1899-12-30 (the 1900 leap-year bug is baked in).
_EXCEL_EPOCH = dt.date(1899, 12, 30)


class ParseError(ValueError):
    """Raised when a value cannot be interpreted; carries the offending input."""


def clean_text(value: object) -> str | None:
    """Collapse whitespace, drop control characters, return ``None`` when empty."""
    if value is None:
        return None
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    text = str(value)
    text = text.replace(" ", " ")
    text = "".join(ch for ch in text if ch == "\n" or unicodedata.category(ch)[0] != "C")
    text = re.sub(r"\s+", " ", text).strip()
    return text or None


def parse_decimal(value: object, decimal_sep: str | None = None) -> Decimal | None:
    """Parse an amount.

    ``decimal_sep`` forces the interpretation when the source format is known
    (ASN uses ``','``). Without it the separator is inferred:

    * both ``.`` and ``,`` present -> the rightmost one is the decimal separator
    * a single separator followed by exactly 3 digits -> thousands separator
      (banks always write 2 decimals, so ``1.234`` means 1234)
    * otherwise -> decimal separator
    """
    if value is None:
        return None
    if isinstance(value, Decimal):
        return value.quantize(TWOPLACES)
    if isinstance(value, bool):
        raise ParseError(f"not an amount: {value!r}")
    if isinstance(value, int | float):
        return Decimal(str(value)).quantize(TWOPLACES)

    text = str(value).strip()
    for ch in _CURRENCY_CHARS:
        text = text.replace(ch, "")
    if not text:
        return None

    # Trailing sign, e.g. "12,34-" seen in some Dutch exports.
    negative = False
    if text.endswith(("-", "+")):
        negative = text.endswith("-")
        text = text[:-1]
    elif text.startswith(("-", "+")):
        negative = text.startswith("-")
        text = text[1:]
    if text.startswith("(") and text.endswith(")"):
        negative = True
        text = text[1:-1]
    text = text.strip()
    if not text:
        return None

    if decimal_sep:
        other = "," if decimal_sep == "." else "."
        text = text.replace(other, "")
        text = text.replace(decimal_sep, ".")
    else:
        has_dot, has_comma = "." in text, "," in text
        if has_dot and has_comma:
            sep = "." if text.rfind(".") > text.rfind(",") else ","
            other = "," if sep == "." else "."
            text = text.replace(other, "").replace(sep, ".")
        elif has_dot or has_comma:
            sep = "." if has_dot else ","
            head, _, tail = text.rpartition(sep)
            if text.count(sep) > 1 or len(tail) == 3:
                text = text.replace(sep, "")  # thousands separator
            else:
                text = f"{head}.{tail}"

    if not re.fullmatch(r"\d*\.?\d*", text) or text in {"", "."}:
        raise ParseError(f"not an amount: {value!r}")
    try:
        amount = Decimal(text).quantize(TWOPLACES)
    except InvalidOperation as exc:  # pragma: no cover - defensive
        raise ParseError(f"not an amount: {value!r}") from exc
    return -amount if negative else amount


def parse_date(value: object) -> dt.date | None:
    """Parse a date. Day-first is assumed: both exports use DD-MM-YYYY."""
    if value is None:
        return None
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, dt.date):
        return value
    if isinstance(value, int | float) and not isinstance(value, bool):
        # Excel serial date (xlrd hands these back for date-formatted cells).
        if 1 <= float(value) <= 100_000:
            return _EXCEL_EPOCH + dt.timedelta(days=int(value))
        raise ParseError(f"not a date: {value!r}")

    text = clean_text(value)
    if not text:
        return None
    text = text.split(" ")[0].split("T")[0]
    for fmt in _DATE_FORMATS:
        try:
            return dt.datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    raise ParseError(f"not a date: {value!r}")


_IBAN_RE = re.compile(r"^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$")


def normalize_iban(value: object) -> str | None:
    """Uppercase and de-space an IBAN. Non-IBAN account references are kept as-is
    (KNAB leaves this empty for ATM/card transactions, but foreign accounts happen)."""
    text = clean_text(value)
    if not text:
        return None
    candidate = re.sub(r"[\s.]", "", text).upper()
    if candidate in {"NVT", "N/A", "-", "ONBEKEND"}:
        return None
    return candidate if _IBAN_RE.match(candidate) else text[:34]


def is_valid_iban(value: str | None) -> bool:
    """Structural + mod-97 check. Used to decide whether a value can key an account."""
    if not value:
        return False
    candidate = re.sub(r"\s", "", value).upper()
    if not _IBAN_RE.match(candidate) or not 15 <= len(candidate) <= 34:
        return False
    rearranged = candidate[4:] + candidate[:4]
    digits = "".join(str(int(ch, 36)) for ch in rearranged)
    return int(digits) % 97 == 1


# --------------------------------------------------------------------------------------
# Payment method buckets
# --------------------------------------------------------------------------------------
# Neither source guarantees a closed set, so unknown values fall through to "overig"
# instead of raising. New values are recorded verbatim in `payment_method`.
_PAYMENT_KINDS: dict[str, str] = {
    # KNAB "Betaalwijze"
    "periodieke incasso": "incasso",
    "incasso": "incasso",
    "betaalautomaat": "pin",
    "onbemand tanken": "tanken",
    "ideal": "ideal",
    "overboeking": "overboeking",
    "online betaling": "online",
    "pakketkosten": "kosten",
    "ontvangen betaling": "ontvangst",
    "acceptgiro": "acceptgiro",
    # ASN "Type" codes
    "bea": "pin",
    "ovs": "online",
    "rti": "ontvangst",
    "eic": "incasso",
    "ngi": "interne overboeking",
    "bij": "rente",
    "gea": "opname",
    "pov": "overboeking",
    "ide": "ideal",
    "bvz": "betaalverzoek",
    "ioi": "overboeking",
    "ios": "overboeking",
    # KNAB writes this one out in full; ASN calls the same thing POV.
    "periodieke overboeking": "overboeking",
    # Friendly labels the ASN parser writes into `payment_method`.
    "pinbetaling": "pin",
    "geldopname": "opname",
    "europese incasso": "incasso",
    "interne overboeking": "interne overboeking",
    "rente bijschrijving": "rente",
    "directe overboeking": "overboeking",
    "betaalverzoek": "betaalverzoek",
}


def payment_kind(raw: str | None) -> str:
    if not raw:
        return "overig"
    return _PAYMENT_KINDS.get(raw.strip().lower(), "overig")


# --------------------------------------------------------------------------------------
# Merchant keys (used for rule derivation and recurring detection)
# --------------------------------------------------------------------------------------
# Noise that appears inside pin/iDEAL descriptions and would otherwise make every
# transaction look unique.
_PROCESSOR_PREFIX = re.compile(r"^[A-Za-z0-9.\-]{2,6}\*")

_NOISE_PATTERNS = [
    re.compile(r"\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b"),  # dates, incl. "5.06.2026"
    re.compile(r"\b\d{1,2}[:.Uu]\d{2}(?::\d{2})?\b"),  # times, incl. ASN's "12U39"
    re.compile(r"\bMCC:?\s*\d+\b", re.I),  # card scheme merchant category
    re.compile(r"\bKV\d+\b", re.I),  # ASN terminal reference
    re.compile(r"\bpas(?:volg)?nr\.?\s*\d+\b", re.I),
    re.compile(r"\bkaartnummer\s*[\d*x]+\b", re.I),
    re.compile(r"\b(?:betalingskenmerk|kenmerk|machtiging(?:snummer)?|mandaat)\s*:?\s*\S+", re.I),
    re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b"),  # IBANs
    re.compile(r"\b[A-Z]{2}\d{2}ZZZ\d+\b"),  # incassant IDs
    re.compile(r"\b\d{6,}\b"),  # long reference numbers
    re.compile(r"\b(?:bea|gea|ccv|apple pay|google pay|contactloos|betaalpas|nr)\b", re.I),
]


def merchant_key(
    counterparty_name: str | None, description: str | None, max_words: int = 4
) -> str | None:
    """Best-effort merchant identity for grouping.

    Prefers the counterparty name (reliable for direct debits and transfers) and falls
    back to the leading words of the description (the only signal for card payments,
    where the merchant is the first thing ASN writes).
    """
    base = clean_text(counterparty_name)
    if not base:
        base = clean_text(description)
        if not base:
            return None
        # ASN card and online payments read "MERCHANT >CITY date time ...", so
        # everything from the ">" onwards is location and terminal detail.
        if ">" in base:
            base = base.split(">", 1)[0]
        # Payment processors prefix the merchant with their own tag: "CCV*Kaas &
        # Kaasjes", "BCK*Shell Nederland", "PAY.nl*Bloem Atelier". The shop after the
        # asterisk is the part worth grouping on.
        base = _PROCESSOR_PREFIX.sub("", base)
        for pattern in _NOISE_PATTERNS:
            base = pattern.sub(" ", base)
        base = re.sub(r"\s+", " ", base).strip()
        # Store numbers and other bare digits vary per location and per visit.
        words = [w for w in base.split(" ") if len(w) > 1 and not w.isdigit()][:max_words]
        base = " ".join(words)
    key = re.sub(r"[^a-z0-9 ]+", " ", base.lower())
    key = re.sub(r"\s+", " ", key).strip()
    return key or None


# --------------------------------------------------------------------------------------
# Bank identification
# --------------------------------------------------------------------------------------
# Only the banks that appear as *my own* accounts need a friendly name; anything else
# falls back to the raw 4-letter bank code from the IBAN.
_BANK_CODES = {
    "KNAB": "KNAB",
    "ASNB": "ASN",
    "INGB": "ING",
    "RABO": "Rabobank",
    "ABNA": "ABN AMRO",
    "SNSB": "SNS",
    "BUNQ": "bunq",
    "TRIO": "Triodos",
    "RBRB": "RegioBank",
    "REVO": "Revolut",
}


def bank_from_iban(iban: str | None, default: str = "Onbekend") -> str:
    """Derive the bank from the IBAN's institution code (NL** BBBB ...)."""
    if not iban or len(iban) < 8:
        return default
    code = iban[4:8].upper()
    return _BANK_CODES.get(code, code if code.isalpha() else default)


def merchant_group_key(counterparty_name: str | None, description: str | None) -> str | None:
    """Coarser identity used when deriving rules.

    Card descriptions carry the branch location ("ALDI 1234 AMSTERDAM" vs "ALDI 1234
    UTRECHT"), which would split one merchant into many small groups. Grouping on the
    leading word keeps them together; the derived pattern is still verified against the
    group's own text, and the purity threshold rejects groups that mix categories.

    A one- or two-letter opening word ("A. Voorbeeld", "DE LINDE") carries no identity
    of its own, so the next word joins it.

    This shortening applies only to descriptions. A counterparty name is already an
    identity and is kept in full: truncating it would file "Jan Jansen" and "Jan de
    Vries" under the same merchant.
    """
    if clean_text(counterparty_name):
        return merchant_key(counterparty_name, description)

    key = merchant_key(None, description, max_words=2)
    if not key:
        return None
    words = key.split(" ")
    if len(words) > 1 and len(words[0]) >= 3:
        return words[0]
    return key
