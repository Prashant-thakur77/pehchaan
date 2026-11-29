"""GET /api/config (engine facts for the Engine panel) and GET/PATCH /api/settings (caution, voice, rate)."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from .. import db, languages, service
from ..config import settings
from ..engine import features
from ..errors import AppError

router = APIRouter(prefix="/api")


@router.get("/config")
def get_config() -> dict[str, Any]:
    eng = service.engine()
    th = eng.thresholds()
    model = (
        features.wavlm_info()
        if eng.kind == "wavlm"
        else {"name": "MFCC 13 + deltas", "layer": None, "params": 0, "device": "cpu"}
    )
    return {
        "features": eng.kind,
        "model": model,
        "thresholds": {
            "cutoff": round(th.cutoff, 4),
            "margin": round(th.margin, 4),
            "from_loo": eng.cal.from_loo,
        },
        "phrase_score": eng.mode,
        "augment": eng.use_augment,
        "tts": settings.tts,
        "compare_asr": settings.compare_asr,
    }


class SettingsPatch(BaseModel):
    caution: Literal["savdhan", "santulit", "tez"] | None = None
    tts_rate: float | None = Field(default=None, ge=0.5, le=1.5)
    voice: str | None = Field(default=None, max_length=200)
    noise_suppression: bool | None = None
    language: str | None = Field(default=None, max_length=8)


def _settings_json() -> dict[str, Any]:
    s = db.get_settings()
    return {
        "caution": s["caution"],
        "tts_rate": float(s["tts_rate"]),
        "voice": s["voice"],
        "noise_suppression": s["noise_suppression"] == "1",
        "language": languages.valid(s.get("language")),
    }


@router.get("/settings")
def get_settings() -> dict[str, Any]:
    return _settings_json()


@router.patch("/settings")
def patch_settings(body: SettingsPatch) -> dict[str, Any]:
    patch = body.model_dump(exclude_none=True)
    if "language" in patch and patch["language"] not in languages.codes():
        raise AppError(422, "bad_request", "unknown language")
    for k, v in patch.items():
        db.set_setting(k, ("1" if v else "0") if isinstance(v, bool) else str(v))
    return _settings_json()
