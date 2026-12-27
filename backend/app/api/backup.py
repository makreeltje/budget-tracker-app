"""Whole-database backup and restore.

Distinct from ``/api/imports``, which reads bank exports and reconciles them against
existing transactions. This reads a snapshot this app produced and replaces
everything with it - a full restore, not a merge.
"""

from __future__ import annotations

import datetime as dt
import json

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api._json import ExactJSONResponse
from app.config import settings
from app.db import get_db
from app.security import current_user
from app.services.backup import BackupFormatError, export_data, import_data

router = APIRouter(prefix="/api/backup", tags=["backup"], dependencies=[Depends(current_user)])

MAX_UPLOAD_BYTES = 200 * 1024 * 1024


@router.get("/export")
def export_backup(db: Session = Depends(get_db)):
    """Every transaction, account, category, budget, rule and recurring series, as
    one downloadable JSON file. Login accounts are not included - a restore never
    hands your login, or a production OIDC identity, to whichever machine you import
    into."""
    payload = export_data(db, settings.app_version)
    stamp = dt.datetime.now(dt.UTC).strftime("%Y%m%d-%H%M%S")
    return ExactJSONResponse(
        payload,
        headers={
            "Content-Disposition": f'attachment; filename="budget-tracker-backup-{stamp}.json"'
        },
    )


@router.post("/import")
async def import_backup(
    file: UploadFile = File(...),
    confirm: bool = Query(
        False, description="Moet true zijn: dit vervangt alle bestaande data in deze installatie"
    ),
    db: Session = Depends(get_db),
):
    # A public demo would otherwise let any visitor replace the whole database with an
    # uploaded file. Exporting stays allowed: that only ever hands out invented data.
    if settings.demo_mode:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Een back-up terugzetten kan niet in de demo"
        )
    if not confirm:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Bevestig expliciet (confirm=true): dit vervangt alle bestaande transacties, "
            "categorieën, regels en budgetten in deze installatie",
        )

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            f"Bestand is groter dan {MAX_UPLOAD_BYTES // 1024 // 1024} MB",
        )
    try:
        payload = json.loads(data)
    except json.JSONDecodeError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Ongeldig JSON-bestand: {exc}") from exc

    try:
        counts = import_data(db, payload)
    except BackupFormatError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    db.commit()
    return {"restored": counts}
