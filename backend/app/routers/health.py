"""GET /api/health: liveness plus whether templates are loaded."""

from __future__ import annotations

from fastapi import APIRouter

from .. import state
from ..config import settings

router = APIRouter(prefix="/api")


@router.get("/health")
def health() -> dict[str, object]:
    return {
        "ok": True,
        "ready": state.is_ready(),
        "features": settings.features,
        "compare_asr": settings.compare_asr,
        "version": settings.version,
    }
