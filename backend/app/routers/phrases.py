"""Phrases and their samples: list, create, edit, delete, upload a take, re-record, self-test."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, File, UploadFile
from pydantic import BaseModel, Field

from .. import db, service

router = APIRouter(prefix="/api")


class PhraseIn(BaseModel):
    text: str = Field(min_length=1, max_length=60)
    sentence: str = Field(default="", max_length=200)
    sentence_hi: str | None = Field(default=None, max_length=200)
    urgent: bool = False
    kind: Literal["words", "sound"] = "words"
    icon: str | None = Field(default=None, max_length=20, pattern=r"^[a-z]+$")


class PhrasePatch(BaseModel):
    text: str | None = Field(default=None, min_length=1, max_length=60)
    sentence: str | None = Field(default=None, max_length=200)
    sentence_hi: str | None = Field(default=None, max_length=200)
    urgent: bool | None = None
    icon: str | None = Field(default=None, max_length=20, pattern=r"^[a-z]+$")


@router.get("/phrases")
def list_phrases() -> list[dict[str, Any]]:
    return service.list_phrases()


@router.post("/phrases")
def create_phrase(body: PhraseIn) -> dict[str, str]:
    sentence = body.sentence.strip() or body.text.strip()
    pid = db.create_phrase(
        body.text.strip(), sentence, (body.sentence_hi or "").strip() or None, body.urgent, body.kind, body.icon
    )
    service.engine().ensure_phrase(pid)
    return {"id": pid}


@router.patch("/phrases/{pid}")
def patch_phrase(pid: str, body: PhrasePatch) -> dict[str, bool]:
    service.must_phrase(pid)
    db.update_phrase(pid, body.model_dump(exclude_none=True))
    return {"ok": True}


@router.delete("/phrases/{pid}")
def delete_phrase(pid: str) -> dict[str, bool]:
    service.delete_phrase(pid)
    return {"ok": True}


@router.post("/phrases/{pid}/samples")
async def add_sample(pid: str, audio: UploadFile = File(...)) -> dict[str, Any]:
    data = await audio.read()
    return service.add_sample(pid, data)


@router.delete("/phrases/{pid}/samples")
def clear_samples(pid: str) -> dict[str, bool]:
    service.clear_samples(pid)
    return {"ok": True}


@router.get("/phrases/{pid}/samples")
def list_samples(pid: str) -> list[dict[str, Any]]:
    service.must_phrase(pid)
    return [
        {
            "id": s["id"],
            "source": s["source"],
            "seconds": s["seconds"],
            "at": s["created_at"],
            "url": f"/api/samples/{s['id']}/audio",
        }
        for s in db.list_samples(pid)
    ]


@router.post("/phrases/{pid}/selftest")
def self_test(pid: str) -> dict[str, Any]:
    return service.self_test(pid)
