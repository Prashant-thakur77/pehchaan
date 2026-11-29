"""GET/POST /api/profile. Creating the profile preloads the starter and system phrases."""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

from .. import db, languages, lifecycle, seed
from ..errors import AppError

router = APIRouter(prefix="/api")


class ProfileIn(BaseModel):
    speaker_name: str = Field(min_length=1, max_length=60)
    caregiver_name: str = Field(default="", max_length=60)
    language: str = Field(default="hi", max_length=8)


@router.get("/profile")
def get_profile() -> dict[str, str]:
    p = db.get_profile()
    if p is None:
        raise AppError(404, "no_profile")
    return {"speaker_name": p["speaker_name"], "caregiver_name": p["caregiver_name"] or ""}


@router.post("/profile")
def set_profile(body: ProfileIn) -> dict[str, bool]:
    created = db.set_profile(body.speaker_name.strip(), body.caregiver_name.strip())
    if created:
        lang = languages.valid(body.language)
        db.set_setting("language", lang)
        db.insert_starter_phrases(lang)
    return {"ok": True, "created": created}


@router.delete("/profile")
def delete_profile() -> dict[str, bool]:
    """Start over: removes the profile, phrases, recordings of samples, events and alerts."""
    seed.clear_data()
    lifecycle.load_engine()
    return {"ok": True}


@router.get("/languages")
def list_languages() -> list[dict[str, object]]:
    return languages.public()
