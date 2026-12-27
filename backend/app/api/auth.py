"""Authentication: OIDC with a local username/password fallback."""

from __future__ import annotations

import datetime as dt
import logging

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import User
from app.schemas import AuthOptions, BootstrapRequest, LoginRequest, UserOut
from app.security import (
    clear_session_cookie,
    create_session_token,
    current_user,
    hash_password,
    set_session_cookie,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])
logger = logging.getLogger("budget-tracker.auth")

_oauth = None


def _get_oauth():
    """Lazily configure the OIDC client so the app still boots without a provider."""
    global _oauth
    if _oauth is not None:
        return _oauth
    if not (settings.oidc_enabled and settings.oidc_issuer and settings.oidc_client_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "OIDC is niet geconfigureerd")
    from authlib.integrations.starlette_client import OAuth

    oauth = OAuth()
    oauth.register(
        name="oidc",
        server_metadata_url=settings.oidc_issuer.rstrip("/") + "/.well-known/openid-configuration",
        client_id=settings.oidc_client_id,
        client_secret=settings.oidc_client_secret,
        client_kwargs={"scope": settings.oidc_scopes},
    )
    _oauth = oauth
    return _oauth


def _user_count(db: Session) -> int:
    return db.scalar(select(func.count(User.id))) or 0


@router.get("/options", response_model=AuthOptions)
def options(db: Session = Depends(get_db)) -> AuthOptions:
    return AuthOptions(
        oidc_enabled=bool(settings.oidc_enabled and settings.oidc_issuer),
        local_enabled=settings.local_auth_enabled,
        needs_bootstrap=_user_count(db) == 0,
        demo_mode=settings.demo_mode,
    )


@router.post("/bootstrap", response_model=UserOut)
def bootstrap(payload: BootstrapRequest, response: Response, db: Session = Depends(get_db)):
    """Create the first local account. Refused once any user exists."""
    if _user_count(db) > 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Er bestaat al een gebruiker")
    user = User(
        username=payload.username,
        email=payload.email,
        password_hash=hash_password(payload.password),
        display_name=payload.username,
        last_login_at=dt.datetime.now(dt.UTC),
    )
    db.add(user)
    db.commit()
    set_session_cookie(response, create_session_token(user))
    return user


@router.post("/login", response_model=UserOut)
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    if not settings.local_auth_enabled:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Lokaal inloggen is uitgeschakeld")
    user = db.scalar(select(User).where(User.username == payload.username))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Onjuiste gebruikersnaam of wachtwoord")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is gedeactiveerd")
    user.last_login_at = dt.datetime.now(dt.UTC)
    db.commit()
    set_session_cookie(response, create_session_token(user))
    return user


@router.post("/logout")
def logout(response: Response):
    clear_session_cookie(response)
    return {"ok": True}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.get("/oidc/login")
async def oidc_login(request: Request):
    oauth = _get_oauth()
    redirect_uri = settings.base_url.rstrip("/") + "/api/auth/oidc/callback"
    # Logged because "redirect_uri mismatch" is an Authentik-side rejection: the exact
    # string sent is the one fact needed to tell a BASE_URL misconfiguration apart from
    # a typo in the provider's Redirect URIs list, and it is otherwise only visible in
    # the browser address bar for a moment before the error page replaces it.
    logger.info("OIDC-login gestart, redirect_uri=%s issuer=%s", redirect_uri, settings.oidc_issuer)
    return await oauth.oidc.authorize_redirect(request, redirect_uri)


@router.get("/oidc/callback")
async def oidc_callback(request: Request, db: Session = Depends(get_db)):
    oauth = _get_oauth()
    try:
        token = await oauth.oidc.authorize_access_token(request)
    except Exception as exc:  # noqa: BLE001 - provider errors vary wildly
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"OIDC-login mislukt: {exc}") from exc

    claims = token.get("userinfo") or {}
    if not claims:
        claims = await oauth.oidc.userinfo(token=token)
    subject = claims.get("sub")
    email = (claims.get("email") or "").lower() or None
    if not subject:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "OIDC-token bevat geen 'sub'")

    allowed = settings.oidc_allowed_email_list
    if allowed and (email or "") not in allowed:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Dit account mag niet inloggen")

    user = db.scalar(select(User).where(User.oidc_subject == subject))
    if user is None and email:
        user = db.scalar(select(User).where(User.email == email))
    if user is None and _user_count(db) == 0:
        user = User(
            username=claims.get("preferred_username") or email or subject,
            email=email,
            display_name=claims.get("name"),
        )
        db.add(user)
    if user is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Geen lokaal account gekoppeld aan deze OIDC-identiteit",
        )

    user.oidc_subject = subject
    user.display_name = user.display_name or claims.get("name")
    user.last_login_at = dt.datetime.now(dt.UTC)
    db.commit()

    response = RedirectResponse(url="/", status_code=status.HTTP_302_FOUND)
    set_session_cookie(response, create_session_token(user))
    return response
