"""Spreadsheet reading with fallbacks.

Bank ".xls" downloads are not reliably BIFF: they are sometimes an HTML table or a
renamed .xlsx. Each backend is tried in turn so a format switch on the bank's side
does not break the import.

Every sheet in a workbook is read, not just the first one. A Google Sheets export
carries the whole administration - the entry tab, the settings tab, the yearly
overview - and the interesting one is rarely first.
"""

from __future__ import annotations

import datetime as dt
import io

from app.parsers.base import UnsupportedFileError
from app.parsers.headers import overlap_score

Rows = list[list[object]]
Sheet = tuple[str, Rows]


def _read_xlrd(data: bytes) -> list[Sheet] | None:
    try:
        import xlrd
    except ImportError:  # pragma: no cover
        return None
    try:
        book = xlrd.open_workbook(file_contents=data)
    except Exception:
        return None

    sheets: list[Sheet] = []
    for sheet in book.sheets():
        rows: Rows = []
        for r in range(sheet.nrows):
            row: list[object] = []
            for c in range(sheet.ncols):
                cell = sheet.cell(r, c)
                value: object = cell.value
                if cell.ctype == 3:  # XL_CELL_DATE
                    import xlrd.xldate

                    parts = xlrd.xldate.xldate_as_tuple(cell.value, book.datemode)
                    value = dt.date(parts[0], parts[1], parts[2]) if parts[0] else cell.value
                row.append(value)
            rows.append(row)
        sheets.append((sheet.name, rows))
    return sheets or None


def _read_openpyxl(data: bytes) -> list[Sheet] | None:
    try:
        from openpyxl import load_workbook
    except ImportError:  # pragma: no cover
        return None
    try:
        book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    except Exception:
        return None
    return [
        (name, [list(row) for row in book[name].iter_rows(values_only=True)])
        for name in book.sheetnames
    ] or None


def _read_html_tables(data: bytes) -> list[Sheet] | None:
    """Some bank exports are an HTML <table> with an .xls extension."""
    head = data[:4096].lstrip().lower()
    if not (head.startswith(b"<") or b"<table" in head):
        return None
    try:
        from lxml import html as lxml_html
    except ImportError:  # pragma: no cover
        return None
    try:
        tree = lxml_html.fromstring(data)
    except Exception:
        return None

    sheets: list[Sheet] = []
    for index, table in enumerate(tree.xpath("//table"), start=1):
        rows: Rows = []
        for tr in table.xpath(".//tr"):
            cells = tr.xpath("./th|./td")
            if cells:
                rows.append([(c.text_content() or "").strip() for c in cells])
        if rows:
            sheets.append((f"tabel {index}", rows))
    return sheets or None


def _non_empty(cell: object) -> bool:
    return cell is not None and str(cell).strip() != ""


def read_sheets(data: bytes) -> list[Sheet]:
    """Every sheet in the workbook, blank rows removed. Raises if unreadable."""
    for reader in (_read_html_tables, _read_xlrd, _read_openpyxl):
        sheets = reader(data)
        if sheets:
            populated = [
                (name, [row for row in rows if any(_non_empty(cell) for cell in row)])
                for name, rows in sheets
            ]
            populated = [(name, rows) for name, rows in populated if rows]
            if populated:
                return populated
    raise UnsupportedFileError("Bestand kon niet als spreadsheet gelezen worden")


def read_rows(data: bytes, sheet_name: str | None = None) -> Rows:
    """Rows of one sheet: the named one when present, otherwise the first."""
    sheets = read_sheets(data)
    if sheet_name:
        for name, rows in sheets:
            if name.strip().lower() == sheet_name.strip().lower():
                return rows
    return sheets[0][1]


def best_sheet(
    data: bytes, expected: list[str], preferred_name: str | None = None, max_scan: int = 15
) -> Rows:
    """The sheet whose header best matches ``expected``.

    The documented sheet name wins when it is there and its header fits, so an export
    that merely adds tabs keeps behaving the same. Otherwise every sheet is scored, so
    a renamed tab - or a whole workbook uploaded at once - still lands on the right data.
    """
    sheets = read_sheets(data)

    def score(rows: Rows) -> float:
        return max((overlap_score(row, expected) for row in rows[:max_scan]), default=0.0)

    if preferred_name:
        for name, rows in sheets:
            if name.strip().lower() == preferred_name.strip().lower() and score(rows) > 0:
                return rows
    return max(sheets, key=lambda sheet: score(sheet[1]))[1]
