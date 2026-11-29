"""GET /api/proof: eval/results.json exactly as the eval scripts wrote it."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter

from ..config import settings
from ..errors import AppError

router = APIRouter(prefix="/api")


@router.get("/proof")
def proof() -> dict[str, Any]:
    try:
        data: dict[str, Any] = json.loads(settings.results_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise AppError(404, "not_found") from exc
    return data
