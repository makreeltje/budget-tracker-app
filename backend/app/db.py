from collections.abc import Iterator

from sqlalchemy import Engine, NullPool, create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

engine = create_engine(settings.database_url, pool_pre_ping=True, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)


def probe_engine(url: str) -> Engine:
    """An engine for the readiness check: gives up within seconds instead of hanging.

    No pool, so a busy app (whose pool makes you wait 30 seconds) does not read as a
    database that is gone, and every check really connects.
    """
    return create_engine(
        url,
        poolclass=NullPool,
        connect_args={
            "connect_timeout": 2,
            "options": "-c statement_timeout=2000",
            # A connection that dies halfway is not covered by either of the above.
            "tcp_user_timeout": 2000,
        },
    )


readiness_engine = probe_engine(settings.database_url)


def database_is_ready() -> bool:
    try:
        with readiness_engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return False
    return True


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
