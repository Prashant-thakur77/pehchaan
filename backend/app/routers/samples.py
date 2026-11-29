"""GET /api/samples/{id}/audio: play back a stored take."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import FileResponse

from .. import db
from ..config import settings
from ..errors import AppError

router = APIRouter(prefix="/api")


@router.get("/samples/{sid}/audio")
def sample_audio(sid: str) -> FileResponse:
    s = db.get_sample(sid)
    path = settings.data_dir / s["path"] if s else None
    if path is None or not path.exists():
        raise AppError(404, "not_found")
    return FileResponse(path, media_type="audio/wav")
