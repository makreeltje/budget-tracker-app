"""JSON rendering for endpoints that return plain dicts.

Pydantic serialises ``Decimal`` as an exact string. The report endpoints build plain
dictionaries, which would otherwise be encoded as floats - so the same amount would
arrive as "400.00" from one endpoint and 400.0 from another. This keeps every money
value an exact string across the whole API.
"""

from __future__ import annotations

import datetime as dt
import json
from decimal import Decimal
from typing import Any

from fastapi.responses import JSONResponse


def _default(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, dt.date | dt.datetime):
        return value.isoformat()
    raise TypeError(f"Object of type {type(value).__name__} is not JSON serialisable")


class ExactJSONResponse(JSONResponse):
    def render(self, content: Any) -> bytes:
        return json.dumps(content, default=_default, allow_nan=False).encode("utf-8")
