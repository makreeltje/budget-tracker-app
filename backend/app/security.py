"""Session handling: signed JWT in an http-only cookie, no browser storage."""

from __future__ import annotations

import datetime as dt

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import User

ALGORITHM = "HS256"
# bcrypt hashes at most 72 bytes; anything longer would be silently truncated.
MAX_PASSWORD_BYTES = 72


def hash_password(password: str) -> str:
    encoded = password.encode("utf-8")
    if len(encoded) > MAX_PASSWORD_BYTES:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Wachtwoord mag maximaal {MAX_PASSWORD_BYTES} bytes lang zijn",
        )
    return bcrypt.hashpw(encoded, bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    encoded = password.encode("utf-8")[:MAX_PASSWORD_BYTES]
    try:
        return bcrypt.checkpw(encoded, password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_session_token(user: User) -> str:
    now = dt.datetime.now(dt.UTC)
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "iat": now,
        "exp": now + dt.timedelta(hours=settings.session_ttl_hours),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_session_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        return None


def set_session_cookie(response, token: str) -> None:
    response.set_cookie(
        settings.session_cookie,
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )


def clear_session_cookie(response) -> None:
    response.delete_cookie(settings.session_cookie, path="/")


DEMO_USERNAME = "demo"


def demo_user(db: Session) -> User | None:
    """The account a demo instance hands out to anyone who opens the link."""
    return db.scalar(select(User).where(User.username == DEMO_USERNAME))


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(settings.session_cookie)
    # A demo instance is public by design: no cookie, no login screen, straight in. Safe
    # only because such an instance runs against its own throwaway database - see
    # settings.demo_mode. It stays a fallback rather than a short-circuit so a real
    # session still wins, which keeps the login flow testable on a demo build.
    if not token and settings.demo_mode:
        user = demo_user(db)
        if user is not None:
            return user
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Niet ingelogd")
    payload = decode_session_token(token)
    if not payload:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sessie verlopen of ongeldig")
    user = db.scalar(select(User).where(User.id == int(payload["sub"])))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Gebruiker bestaat niet meer")
    return user
