"""Duplicate detection.

Re-uploading an overlapping period, or migrating the Sheets history for a period that
is also covered by a bank export, must not create double bookings. No single field is
unique, so two keys are derived per transaction:

``strong``
    account + date + amount + counterparty + normalised description + an ordinal that
    distinguishes genuinely repeated identical payments (two identical coffees on the
    same day stay two transactions, but re-importing that file adds nothing).

``weak``
    the same without the description. Used only against rows from a *different*
    source, where the same booking is worded differently.

Detected duplicates are skipped, never overwritten.
"""

from __future__ import annotations

import hashlib
import re
from collections import Counter
from decimal import Decimal

from app.parsers.base import ParsedTransaction

_DESCRIPTION_NOISE = re.compile(r"[^a-z0-9]+")


def _digest(*parts: object) -> str:
    joined = "\x1f".join("" if part is None else str(part) for part in parts)
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()


def _amount_key(amount: Decimal) -> str:
    return f"{Decimal(amount):.2f}"


def _counterparty_key(iban: str | None, name: str | None) -> str:
    if iban:
        return iban.upper()
    if name:
        return _DESCRIPTION_NOISE.sub("", name.lower())
    return ""


def _description_key(description: str | None, length: int = 60) -> str:
    if not description:
        return ""
    return _DESCRIPTION_NOISE.sub("", description.lower())[:length]


def weak_key(
    iban: str,
    booking_date,
    amount: Decimal,
    counterparty_iban: str | None,
    counterparty_name: str | None,
) -> str:
    return _digest(
        iban.upper(),
        booking_date.isoformat(),
        _amount_key(amount),
        _counterparty_key(counterparty_iban, counterparty_name),
    )


def strong_key(
    iban: str,
    booking_date,
    amount: Decimal,
    counterparty_iban: str | None,
    counterparty_name: str | None,
    description: str | None,
    ordinal: int = 0,
) -> str:
    return _digest(
        iban.upper(),
        booking_date.isoformat(),
        _amount_key(amount),
        _counterparty_key(counterparty_iban, counterparty_name),
        _description_key(description),
        ordinal,
    )


def keys_for(transaction: ParsedTransaction, ordinal: int = 0) -> tuple[str, str]:
    """Return ``(strong, weak)`` keys for a parsed transaction."""
    return (
        strong_key(
            transaction.account_iban,
            transaction.booking_date,
            transaction.amount,
            transaction.counterparty_iban,
            transaction.counterparty_name,
            transaction.description,
            ordinal,
        ),
        weak_key(
            transaction.account_iban,
            transaction.booking_date,
            transaction.amount,
            transaction.counterparty_iban,
            transaction.counterparty_name,
        ),
    )


def assign_ordinals(transactions: list[ParsedTransaction]) -> list[int]:
    """Ordinal of each transaction among identical rows *within the same file*.

    File-local numbering is what makes repeated identical payments survive while an
    overlapping re-import still collapses onto the rows already stored.
    """
    seen: Counter[str] = Counter()
    ordinals: list[int] = []
    for transaction in transactions:
        base = strong_key(
            transaction.account_iban,
            transaction.booking_date,
            transaction.amount,
            transaction.counterparty_iban,
            transaction.counterparty_name,
            transaction.description,
            0,
        )
        ordinals.append(seen[base])
        seen[base] += 1
    return ordinals
