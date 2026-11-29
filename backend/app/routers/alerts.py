"""POST /api/alerts/{id}/ack: first ack wins."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from .. import alerts
from ..errors import AppError

router = APIRouter(prefix="/api")


class AckIn(BaseModel):
    by: str = Field(default="caregiver", max_length=60)


@router.post("/alerts/{aid}/ack")
def ack(aid: int, body: AckIn | None = None) -> dict[str, Any]:
    a, first = alerts.ack(aid, (body.by if body else "caregiver") or "caregiver")
    if a is None:
        raise AppError(404, "not_found")
    return {"ok": True, "first": first, "state": a["state"], "acked_by": a["acked_by"]}
