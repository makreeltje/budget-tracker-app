"""Header matching helpers.

Source files are recognised by their column structure, never by filename: the bank
is free to change the filename pattern at any time.
"""

from __future__ import annotations

import re


def norm_header(value: object) -> str:
    """Normalise a header cell so 'Bedrag bij / af' and 'bedrag bij/af' compare equal."""
    text = "" if value is None else str(value)
    text = text.replace(" ", " ").strip().lower()
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def find_header_row(
    rows: list[list[object]], expected: list[str], max_scan: int = 15
) -> int | None:
    """Return the index of the row that looks like the header for ``expected``.

    A preamble above the header is tolerated; a minimum overlap of half the expected
    columns (at least 4) is required so a data row is never mistaken for a header.
    """
    wanted = {norm_header(h) for h in expected}
    threshold = max(4, len(wanted) // 2)
    for index, row in enumerate(rows[:max_scan]):
        present = {norm_header(cell) for cell in row if cell is not None}
        if len(wanted & present) >= threshold:
            return index
    return None


def build_index(header_row: list[object], expected: list[str]) -> dict[str, int]:
    """Map each expected column name to its position in ``header_row``."""
    positions = {}
    for index, cell in enumerate(header_row):
        key = norm_header(cell)
        if key and key not in positions:
            positions[key] = index
    return {
        name: positions[norm_header(name)] for name in expected if norm_header(name) in positions
    }


def overlap_score(row: list[object], expected: list[str]) -> float:
    """Fraction of ``expected`` columns present in ``row``. Used for format detection."""
    wanted = {norm_header(h) for h in expected}
    present = {norm_header(cell) for cell in row if cell is not None}
    return len(wanted & present) / len(wanted) if wanted else 0.0
