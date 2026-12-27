from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from app.api import (
    accounts,
    ai_suggestions,
    auth,
    backup,
    budgets,
    categories,
    demo,
    imports,
    recurring,
    reports,
    rules,
    transactions,
)
from app.config import settings
from app.db import SessionLocal, database_is_ready
from app.parsers.base import UnsupportedFileError
from app.seed import bootstrap_user, seed_categories

logger = logging.getLogger("budget-tracker")
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    # The session is closed before yielding, on purpose. Holding it open for the app's
    # lifetime leaves a connection "idle in transaction" after the last read, and its
    # ACCESS SHARE lock then blocks the TRUNCATE that /api/demo/reset does - the reset
    # simply hangs until this connection goes away.
    with SessionLocal() as db:
        if settings.demo_mode:
            # A demo instance rebuilds itself from nothing on every start, which is also
            # how whatever visitors did last time gets cleaned up. Destructive by design,
            # and therefore gated on a flag you would never set on a real instance.
            try:
                from app.services import demo

                counts = demo.reset(db)
                logger.info(
                    "Demodata aangemaakt: %s transacties op %s rekeningen",
                    counts["transactions"],
                    counts["accounts"],
                )
            except Exception:  # noqa: BLE001 - a broken demo must not take the app down
                db.rollback()
                logger.exception("Demodata aanmaken mislukt")
        else:
            try:
                created = seed_categories(db)
                username = bootstrap_user(db)
                db.commit()
                if created:
                    logger.info("Categorieën aangemaakt: %s", ", ".join(created))
                if username:
                    logger.info("Lokale gebruiker aangemaakt: %s", username)
            except Exception:  # noqa: BLE001 - never block startup on seeding
                db.rollback()
                logger.exception("Seeding overgeslagen")
    yield


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)

app.add_middleware(SessionMiddleware, secret_key=settings.secret_key, same_site="lax")
if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

for module in (
    auth,
    accounts,
    categories,
    budgets,
    transactions,
    rules,
    ai_suggestions,
    imports,
    recurring,
    reports,
    backup,
    demo,
):
    app.include_router(module.router)


@app.exception_handler(UnsupportedFileError)
async def unsupported_file_handler(request: Request, exc: UnsupportedFileError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


@app.get("/api/health")
def health():
    """Also reports the build, so you can tell what is deployed without logging in.

    Says nothing about the database, on purpose: this is the liveness check, and
    restarting the app does not repair a database. See /api/ready for that.
    """
    return {"status": "ok", "app": settings.app_name, "version": settings.app_version}


@app.get("/api/ready")
def ready():
    """Readiness: 200 once the database answers, 503 while it does not."""
    if not database_is_ready():
        return JSONResponse(status_code=503, content={"status": "database niet bereikbaar"})
    return {"status": "ok"}


def mount_frontend(app: FastAPI, static_dir: Path) -> None:
    """Serve the built SPA; any path that is not a file falls back to index.html."""
    app.mount("/assets", StaticFiles(directory=static_dir / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str):
        # full_path is already percent-decoded and may hold "../" or be absolute, and
        # this route needs no login: only serve what really lives in static_dir.
        candidate = static_dir / full_path
        if candidate.is_file() and candidate.resolve().is_relative_to(static_dir.resolve()):
            return FileResponse(candidate)
        return FileResponse(static_dir / "index.html")


# The built frontend is copied into backend/static in the container image.
if STATIC_DIR.is_dir():
    mount_frontend(app, STATIC_DIR)
