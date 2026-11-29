"""GET/POST /api/profile. Creating the profile preloads the starter and system phrases."""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

from .. import db
from ..errors import AppError

router = APIRouter(prefix="/api")


class ProfileIn(BaseModel):
    speaker_name: str = Field(min_length=1, max_length=60)
    caregiver_name: str = Field(default="", max_length=60)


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
        db.insert_starter_phrases()
    return {"ok": True, "created": created}
