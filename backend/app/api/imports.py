from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ImportBatch, Transaction
from app.parsers.base import UnsupportedFileError
from app.schemas import BalanceGap, ImportBatchOut, ImportFileReport, ImportResponse
from app.security import current_user
from app.services.balances import find_balance_gaps
from app.services.import_service import ImportReport, import_file

router = APIRouter(prefix="/api/imports", tags=["imports"], dependencies=[Depends(current_user)])

MAX_UPLOAD_BYTES = 50 * 1024 * 1024


@router.post("/upload", response_model=ImportResponse)
async def upload(
    files: list[UploadFile] = File(...),
    dry_run: bool = Query(False, description="Alles verwerken maar niets opslaan"),
    db: Session = Depends(get_db),
):
    """Import KNAB (.xls), ASN (.csv or .zip), an ICS credit-card statement (.pdf) or
    a 'Invoer BANK' export.

    The format is detected from the file's own structure/content, so any of these can
    be uploaded together in one go.
    """
    report = ImportReport()
    for upload_file in files:
        data = await upload_file.read()
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                f"{upload_file.filename} is groter dan {MAX_UPLOAD_BYTES // 1024 // 1024} MB",
            )
        if not data:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, f"{upload_file.filename} is leeg")
        try:
            report.files.extend(
                import_file(db, data, upload_file.filename or "upload", dry_run=dry_run)
            )
        except UnsupportedFileError as exc:
            db.rollback()
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY, f"{upload_file.filename}: {exc}"
            ) from exc

    # A dry run never adds transaction rows to the session (see the loop above), so
    # there is nothing yet to check the chain against - the gap check only runs for a
    # real import. A genuine gap in a previewed file still surfaces the next time you
    # actually import it.
    gaps: list[BalanceGap] = []
    if not dry_run:
        touched_accounts = {aid for item in report.files for aid in item.account_ids}
        gaps = [BalanceGap(**gap) for gap in find_balance_gaps(db, touched_accounts)]
        db.commit()
    else:
        db.rollback()
    return ImportResponse(
        files=[ImportFileReport(**vars(item)) for item in report.files],
        totals=report.totals,
        balance_gaps=gaps,
    )


@router.get("", response_model=list[ImportBatchOut])
def list_batches(limit: int = Query(50, ge=1, le=200), db: Session = Depends(get_db)):
    rows = db.scalars(select(ImportBatch).order_by(ImportBatch.id.desc()).limit(limit))
    return [ImportBatchOut.model_validate(row) for row in rows]


@router.get("/{batch_id}")
def get_batch(batch_id: int, db: Session = Depends(get_db)):
    batch = db.get(ImportBatch, batch_id)
    if batch is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Import niet gevonden")
    return {
        "batch": ImportBatchOut.model_validate(batch),
        "details": batch.details or {},
    }


@router.delete("/{batch_id}")
def rollback_batch(batch_id: int, db: Session = Depends(get_db)):
    """Undo one import by deleting the transactions it created."""
    batch = db.get(ImportBatch, batch_id)
    if batch is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Import niet gevonden")
    removed = db.execute(
        delete(Transaction).where(Transaction.import_batch_id == batch_id)
    ).rowcount
    db.delete(batch)
    db.commit()
    return {"deleted_batch": batch_id, "deleted_transactions": removed}
