"""Container sniffing: is this payload a spreadsheet, an archive, or delimited text?

Lives apart from the format detection so the individual parsers can ask the question
without importing the detector that dispatches to them.
"""

from __future__ import annotations

import io
import zipfile

_OLE2_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_ZIP_MAGIC = b"PK\x03\x04"


def as_stream(data: bytes) -> io.BytesIO:
    return io.BytesIO(data)


def is_zip_archive(data: bytes) -> bool:
    """True for a real archive, False for .xlsx (which is also a zip)."""
    if not data.startswith(_ZIP_MAGIC):
        return False
    try:
        with zipfile.ZipFile(as_stream(data)) as archive:
            names = archive.namelist()
    except zipfile.BadZipFile:
        return False
    return "[Content_Types].xml" not in names


def is_spreadsheet(data: bytes) -> bool:
    """True for OLE2 (.xls), xlsx, and the HTML tables banks hand out as ".xls"."""
    if data.startswith(_OLE2_MAGIC):
        return True
    if data.startswith(_ZIP_MAGIC) and not is_zip_archive(data):
        return True
    head = data[:4096].lstrip().lower()
    return head.startswith(b"<") or b"<table" in head
