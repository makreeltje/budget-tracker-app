"""Invented data for a public demo instance.

The data is generated as **ASN export files** and pushed through the ordinary import
pipeline rather than inserted as rows. That costs a little more code here and buys a
demo that behaves like the real thing: the same parsing, the same deduplication, the
same rule matching, the same internal-transfer detection and the same running balance
per transaction. A demo built from hand-placed rows looks right until a visitor clicks
something that depends on any of that.

Everything here is fictional. The safety property that matters is not in this file
though: a demo instance runs against its own database with its own credentials, so it
has no way to reach real data even if this module were wrong.
"""

from __future__ import annotations

import datetime as dt
import random
from decimal import Decimal

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.config import settings
from app.models import (
    Account,
    Category,
    CategoryRule,
    Direction,
    MatchField,
    MatchType,
    Transaction,
    User,
)
from app.security import DEMO_USERNAME, hash_password
from app.services import import_service, recurring
from app.services.categorization import apply_rule_to_existing

# One "current account" it all runs through, plus a savings account it feeds - enough to
# show transfers between your own accounts without inventing a whole bank.
CURRENT_IBAN = "NL01DEMO0123456789"
SAVINGS_IBAN = "NL01DEMO9876543210"
OWNER = "J. Demo"

# (counterparty, description, category, amount range, times per month)
_MONTHLY: list[tuple[str, str, str, tuple[float, float], int]] = [
    ("Hypotheekbank N.V.", "Maandtermijn hypotheek", "Hypotheek", (980.0, 980.0), 1),
    ("Zorgverzekeraar", "Zorgpremie", "Rekeningen", (152.4, 152.4), 1),
    ("Energie Direct", "Voorschot stroom en gas", "Rekeningen", (145.0, 165.0), 1),
    ("Waterleiding", "Termijnbedrag water", "Rekeningen", (18.5, 18.5), 1),
    ("Mobiel Abonnement", "Maandbedrag", "Rekeningen", (22.5, 22.5), 1),
    ("Streamingdienst", "Maandabonnement", "Abonnementen", (11.99, 11.99), 1),
    ("Muziekdienst", "Maandabonnement", "Abonnementen", (10.99, 10.99), 1),
    ("Sportschool", "Maandcontributie", "Sporten", (29.5, 29.5), 1),
    ("Autoverzekering", "Maandpremie", "Rekeningen", (64.2, 64.2), 1),
]

_GROCERIES = ["Supermarkt Centrum", "Buurtsuper", "Versmarkt", "Biologische Winkel"]
_FUEL = ["Tankstation A2", "Laadpaal Plein", "Tankstation Ring"]
_TAKEAWAY = ["Pizzeria Napoli", "Sushi Point", "Snackbar De Hoek", "Koffiehuis"]
_FUN = ["Bioscoop", "Museumkaart", "Dierentuin", "Zwembad"]
_HOME = ["Bouwmarkt", "Woonwinkel", "Tuincentrum"]


def _fmt(value: Decimal) -> str:
    """ASN writes amounts with a comma decimal separator."""
    return f"{value:.2f}".replace(".", ",")


class _Ledger:
    """Collects bookings for one account, then writes them as an ASN export.

    The balance is deliberately *not* tracked while adding: bookings arrive in whatever
    order the generator invents them, while the export states the balance before each
    row in date order. Computing it up front produced a chain that did not add up, and
    the app flagged its own demo as an incomplete import. So the running balance is
    applied once, at the end, over the date-sorted rows.
    """

    def __init__(self, iban: str, opening: Decimal) -> None:
        self.iban = iban
        self.opening = opening
        self._movements: list[tuple[dt.date, Decimal, str, str, str, str]] = []

    def add(
        self,
        date: dt.date,
        amount: Decimal,
        *,
        counterparty: str,
        description: str,
        code: str,
        counter_iban: str = "",
    ) -> None:
        self._movements.append((date, amount, counterparty, description, code, counter_iban))

    def lift_above(self, floor: Decimal) -> None:
        """Raise the opening balance so the account never dips below ``floor``.

        Cheaper and far more robust than hand-tuning amounts until a given random seed
        happens to stay positive: whatever the generator invents, the starting buffer is
        set to fit it. A demo current account that goes overdrawn is a distraction the
        viewer will ask about instead of looking at the app.
        """
        balance = self.opening
        lowest = balance
        for _date, amount, *_rest in sorted(self._movements, key=lambda m: m[0]):
            balance += amount
            lowest = min(lowest, balance)
        if lowest < floor:
            self.opening += floor - lowest

    def to_csv(self) -> bytes:
        balance = self.opening
        rows: list[str] = []
        ordered = sorted(self._movements, key=lambda m: m[0])
        for sequence, (date, amount, counterparty, description, code, counter_iban) in enumerate(
            ordered, start=1
        ):
            stamp = date.strftime("%d-%m-%Y")
            rows.append(
                ";".join(
                    [
                        stamp,
                        self.iban,
                        counter_iban,
                        counterparty,
                        "",
                        "",
                        "",
                        "EUR",
                        _fmt(balance),
                        "EUR",
                        _fmt(amount),
                        stamp,
                        stamp,
                        "7917",
                        code,
                        f"{sequence:06d}",
                        "",
                        description,
                        str(sequence),
                    ]
                )
            )
            balance += amount
        return ("\r\n".join(rows) + "\r\n").encode("utf-8")


def _generate(months: int, seed: int = 20260915) -> tuple[bytes, bytes]:
    """Build one CSV per account covering the last ``months`` months."""
    rng = random.Random(seed)
    today = dt.date.today()
    start = (today.replace(day=1) - dt.timedelta(days=31 * (months - 1))).replace(day=1)

    current = _Ledger(CURRENT_IBAN, Decimal("1250.00"))
    savings = _Ledger(SAVINGS_IBAN, Decimal("4200.00"))

    month = start
    while month <= today:
        last_day = (month.replace(day=28) + dt.timedelta(days=4)).replace(day=1) - dt.timedelta(
            days=1
        )

        # Bound as defaults, not captured: a closure over the loop variables would
        # silently follow them to the next month if it were ever called later.
        def day(number: int, _month: dt.date = month, _last: dt.date = last_day) -> dt.date:
            return _month.replace(day=min(number, _last.day))

        # Salary first, so the month always starts funded.
        salary = Decimal(str(round(rng.uniform(2850, 2950), 2)))
        current.add(
            day(24), salary, counterparty="Werkgever B.V.", description="Salaris", code="OVS"
        )

        for counterparty, description, _category, (low, high), times in _MONTHLY:
            for _ in range(times):
                amount = -Decimal(str(round(rng.uniform(low, high), 2)))
                current.add(
                    day(rng.randint(2, 28)),
                    amount,
                    counterparty=counterparty,
                    description=description,
                    code="EIC",
                )

        for _ in range(rng.randint(8, 13)):
            shop = rng.choice(_GROCERIES)
            current.add(
                day(rng.randint(1, 28)),
                -Decimal(str(round(rng.uniform(9, 78), 2))),
                counterparty=shop,
                description=f"{shop} betaling",
                code="BEA",
            )
        for pool, count, low, high in (
            (_FUEL, rng.randint(1, 3), 35, 85),
            (_TAKEAWAY, rng.randint(1, 4), 11, 46),
            (_FUN, rng.randint(0, 2), 12, 60),
            (_HOME, rng.randint(0, 2), 15, 140),
        ):
            for _ in range(count):
                shop = rng.choice(pool)
                current.add(
                    day(rng.randint(1, 28)),
                    -Decimal(str(round(rng.uniform(low, high), 2))),
                    counterparty=shop,
                    description=f"{shop} betaling",
                    code="BEA",
                )

        # Money set aside, booked on both accounts: the pair is what lets the app
        # recognise it as a transfer between your own accounts instead of an expense.
        put_away = Decimal(str(round(rng.uniform(150, 400), 2)))
        current.add(
            day(25),
            -put_away,
            counterparty=OWNER,
            description="Naar spaarrekening",
            code="IOI",
            counter_iban=SAVINGS_IBAN,
        )
        savings.add(
            day(25),
            put_away,
            counterparty=OWNER,
            description="Van betaalrekening",
            code="IOI",
            counter_iban=CURRENT_IBAN,
        )
        month = (last_day + dt.timedelta(days=1)).replace(day=1)

    # Keep a visible buffer rather than bumping along zero.
    current.lift_above(Decimal("250.00"))
    savings.lift_above(Decimal("0.00"))
    return current.to_csv(), savings.to_csv()


# Rules a demo visitor would otherwise have to invent before anything looks categorised.
# Deliberately not exhaustive: a slice is left uncategorised so the "te categoriseren"
# inbox - which is where you actually spend time in this app - is not an empty state.
_RULES: list[tuple[str, str, str]] = [
    ("Supermarkt", "Supermarkt Centrum", "Boodschappen"),
    ("Buurtsuper", "Buurtsuper", "Boodschappen"),
    ("Versmarkt", "Versmarkt", "Boodschappen"),
    ("Biologische winkel", "Biologische Winkel", "Boodschappen"),
    ("Tankstation", "Tankstation", "Reiskosten"),
    ("Laadpaal", "Laadpaal", "Reiskosten"),
    ("Hypotheek", "Hypotheekbank", "Hypotheek"),
    ("Zorgpremie", "Zorgverzekeraar", "Rekeningen"),
    ("Energie", "Energie Direct", "Rekeningen"),
    ("Water", "Waterleiding", "Rekeningen"),
    ("Autoverzekering", "Autoverzekering", "Rekeningen"),
    ("Mobiel", "Mobiel Abonnement", "Rekeningen"),
    ("Streaming", "Streamingdienst", "Abonnementen"),
    ("Muziek", "Muziekdienst", "Abonnementen"),
    ("Salaris", "Werkgever", "Inkomen"),
    ("Sportschool", "Sportschool", "Sporten"),
    ("Pizzeria", "Pizzeria Napoli", "Takeout"),
    ("Sushi", "Sushi Point", "Takeout"),
    ("Snackbar", "Snackbar De Hoek", "Takeout"),
    ("Bioscoop", "Bioscoop", "Uitjes"),
    ("Bouwmarkt", "Bouwmarkt", "Verbouwen"),
]

# A budget page with nothing in it shows none of what the page is for. These fill every
# month automatically, so no per-month rows have to be invented.
_BUDGETS: dict[str, str] = {
    "Boodschappen": "500.00",
    "Hypotheek": "980.00",
    "Rekeningen": "450.00",
    "Reiskosten": "150.00",
    "Takeout": "90.00",
    "Uitjes": "60.00",
    "Abonnementen": "30.00",
    "Sporten": "30.00",
    "Verbouwen": "100.00",
}


def reset(db: Session) -> dict[str, int]:
    """Wipe every table this app owns and rebuild a fresh demo from scratch.

    Refuses outside demo mode. That guard is a seatbelt, not the safety mechanism: what
    actually protects real data is that a demo instance has its own database.
    """
    if not settings.demo_mode:
        raise RuntimeError("Demodata genereren kan alleen met DEMO_MODE aan")

    db.execute(
        text(
            "TRUNCATE TABLE transactions, import_batches, category_rules, rule_suggestions, "
            "ai_suggestions, budgets, recurring_series, categories, accounts, users, app_state "
            "RESTART IDENTITY CASCADE"
        )
    )

    # A demo is public, so this account is reachable by anyone; it exists to own the
    # session, and the password is irrelevant because demo mode never asks for one.
    db.add(
        User(
            username=DEMO_USERNAME,
            email=None,
            display_name="Demo",
            password_hash=hash_password(f"demo-{random.randbytes(8).hex()}"),
            is_active=True,
        )
    )

    # The "seed once" marker lived in app_state, which the truncate above cleared, so
    # this runs on every reset exactly as it would on a fresh installation.
    from app.seed import seed_categories

    seed_categories(db)
    db.flush()

    current_csv, savings_csv = _generate(settings.demo_months)
    for name, payload in (
        ("demo-betaalrekening.csv", current_csv),
        ("demo-spaar.csv", savings_csv),
    ):
        import_service.import_file(db, payload, name)
    db.flush()

    categories = {row.name: row for row in db.scalars(select(Category))}
    for name, pattern, category_name in _RULES:
        category = categories.get(category_name)
        if category is None:
            continue
        db.add(
            CategoryRule(
                name=name,
                category_id=category.id,
                match_field=MatchField.any_text,
                match_type=MatchType.contains,
                pattern=pattern,
                direction=Direction.both,
                priority=100,
                is_active=True,
                origin="manual",
            )
        )
    for name, amount in _BUDGETS.items():
        if category := categories.get(name):
            category.default_monthly_budget = Decimal(amount)
    db.flush()
    for rule in db.scalars(select(CategoryRule)):
        apply_rule_to_existing(db, rule, only_uncategorised=True)

    accounts = {row.iban: row for row in db.scalars(select(Account))}
    if savings := accounts.get(SAVINGS_IBAN):
        savings.name = "Demo Spaarrekening"
        savings.include_in_budget = False
    if current := accounts.get(CURRENT_IBAN):
        current.name = "Demo Betaalrekening"

    import_service.refresh_internal_transfers(db)
    recurring.refresh(db)
    # Counted before the commit: reading afterwards would open a fresh transaction that
    # nothing closes, and that lingering lock is what a later reset would block on.
    counts = {
        "transactions": len(list(db.scalars(select(Transaction.id)))),
        "accounts": len(accounts),
    }
    db.commit()
    return counts
