"""Initial data: the canonical category list from the 'Settings' tab.

This is a *starting point*, not a fixed list: categories are fully editable through
the UI. Seeding runs once per installation, so a category you delete stays deleted
instead of reappearing on the next restart.
"""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import AppState, Category, User
from app.security import hash_password

# (name, kind). Only 'Inkomen' is income; Sparen/Beleggen are tracked as savings so
# they can be read separately from day-to-day spending. Every kind can be changed per
# category afterwards. Colours are left to the app, which keeps them distinct.
SEED_CATEGORIES: list[tuple[str, str]] = [
    ("Boodschappen", "expense"),
    ("Takeout", "expense"),
    ("Uit eten", "expense"),
    ("Uitjes", "expense"),
    ("Hypotheek", "expense"),
    ("Rekeningen", "expense"),
    ("Random dingen", "expense"),
    ("Reiskosten", "expense"),
    ("Kadotjes", "expense"),
    ("DUO", "expense"),
    ("Vakantie", "expense"),
    ("Sporten", "expense"),
    ("Inkomen", "income"),
    ("Sparen", "savings"),
    ("Beleggen", "savings"),
    ("Verbouwen", "expense"),
    ("Terugbetalen", "expense"),
    ("Aanvulling", "expense"),
    ("Creditcard", "expense"),
    ("Grote uitgave", "expense"),
    ("Abonnementen", "expense"),
]


SEEDED_MARKER = "categories_seeded"


def seed_categories(db: Session) -> list[str]:
    """Create the starting categories, once, on a fresh installation.

    Deliberately not "add whatever is missing": that would run on every start and put
    back every category you ever deleted.
    """
    if db.get(AppState, SEEDED_MARKER) is not None:
        return []

    existing = {name.lower() for (name,) in db.execute(select(Category.name))}
    created = []
    for index, (name, kind) in enumerate(SEED_CATEGORIES):
        if name.lower() in existing:
            continue
        # No colour: the app assigns a distinct one, and you can still override it.
        db.add(Category(name=name, kind=kind, sort_order=index))
        created.append(name)
    db.add(AppState(key=SEEDED_MARKER, value="seed"))
    db.flush()
    return created


def bootstrap_user(db: Session) -> str | None:
    """Create the configured local account when the database has no users yet."""
    if db.scalar(select(func.count(User.id))):
        return None
    if not settings.bootstrap_password:
        return None
    user = User(
        username=settings.bootstrap_username,
        email=(settings.bootstrap_email or "").lower() or None,
        password_hash=hash_password(settings.bootstrap_password),
        display_name=settings.bootstrap_username,
    )
    db.add(user)
    db.flush()
    return user.username
