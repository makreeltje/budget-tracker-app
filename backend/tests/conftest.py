import os

# Point the app at the test database before any app module reads the settings.
os.environ.setdefault(
    "DATABASE_URL", "postgresql+psycopg://budget:budget@localhost:55432/budget_test"
)
os.environ.setdefault("SECRET_KEY", "test-secret-only-used-by-the-test-suite")

import pytest  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app import models  # noqa: F401,E402  - registers the tables
from app.config import settings  # noqa: E402
from app.db import Base  # noqa: E402


@pytest.fixture(scope="session")
def engine():
    engine = create_engine(settings.database_url, future=True)
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as exc:  # noqa: BLE001
        pytest.skip(f"Testdatabase niet bereikbaar ({exc}); start docker compose")
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def db(engine):
    """A session whose writes are rolled back after the test, commits included.

    `autoflush=False` mirrors `SessionLocal` in app/db.py. It is not a detail: with
    the default (autoflush on) every query silently flushes whatever is pending, so
    code that queries for rows it has only `add`ed - and which therefore finds
    nothing in production - passes here. That difference hid a real bug, where a
    freshly imported credit-card settlement was invisible to the pass that pairs it
    against the bank payment it answers.
    """
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint", autoflush=False)
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()
