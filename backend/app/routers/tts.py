"""GET /api/tts?text=: server-side Hindi voice when TTS=piper and a voice is baked in; else 404."""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import Response

from ..engine import tts as tts_engine
from ..errors import AppError

router = APIRouter(prefix="/api")


@router.get("/tts")
def tts(text: str) -> Response:
    if not tts_engine.available():
        raise AppError(404, "tts_off")
    return Response(tts_engine.synthesize(text[:300]), media_type="audio/wav")
