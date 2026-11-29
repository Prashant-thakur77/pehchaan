"""Events: a confirmed phrase (needs the haan token), the help call, retract, today's log + digest."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from .. import service

router = APIRouter(prefix="/api")


class EventIn(BaseModel):
    phrase_id: str = Field(min_length=1, max_length=40)
    utterance_id: str | None = Field(default=None, max_length=40)
    source: Literal["voice", "demo"] = "voice"
    confirm_token: str | None = Field(default=None, max_length=64)


@router.post("/events")
def post_event(body: EventIn) -> dict[str, Any]:
    return service.said(body.phrase_id, body.utterance_id, body.source, body.confirm_token)


@router.post("/events/help")
def help_event() -> dict[str, Any]:
    return service.help_event()


@router.post("/events/{eid}/retract")
def retract(eid: str) -> dict[str, Any]:
    return service.retract(eid)


@router.get("/events")
def events(today: int = 1) -> dict[str, Any]:
    """today=1: since midnight (the caregiver's digest); today=0: the last 7 days."""
    return service.today(1 if today else 7)
