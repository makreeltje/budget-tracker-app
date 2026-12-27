from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.security import current_user
from app.services import demo as demo_service

router = APIRouter(prefix="/api/demo", tags=["demo"], dependencies=[Depends(current_user)])


@router.post("/reset")
def reset(db: Session = Depends(get_db)):
    """Put the demo back to its starting state.

    Same work the container does on start, on demand: everything a visitor changed is
    thrown away and regenerated. Takes a few seconds - it rebuilds the data by running
    generated exports through the real import pipeline.

    Refused unless this instance is a demo. The service layer checks the flag again
    before it truncates anything, because "an endpoint nobody registered" is a weaker
    guarantee than a check right next to the destructive statement.
    """
    if not settings.demo_mode:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Niet gevonden")
    counts = demo_service.reset(db)
    return {"status": "ok", **counts}
