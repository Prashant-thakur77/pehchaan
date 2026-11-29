"""Match an utterance, confirm with the user's own haan/nahi, and the Engine panel data."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, File, Form, UploadFile

from .. import db, languages, service
from ..engine import asr_compare
from ..errors import AppError

router = APIRouter(prefix="/api")


@router.post("/match")
async def match(audio: UploadFile = File(...)) -> dict[str, Any]:
    data = await audio.read()
    out = service.match(data)
    if out.get("utterance_id"):
        r = service.engine().get_recent(out["utterance_id"])
        if r is not None:
            lang = languages.asr_language(db.get_settings().get("language", "hi"))
            asr_compare.submit(out["utterance_id"], r.wav, lang)
    return out


@router.get("/match/{uid}/engine")
def engine_view(uid: str) -> dict[str, Any]:
    view = service.engine().engine_view(uid)
    if view is None:
        raise AppError(404, "expired")
    texts = {p["id"]: p["text"] for p in service.list_phrases()}
    for a in view["align"]:  # type: ignore[union-attr]
        a["text"] = texts.get(a["phrase_id"], a["phrase_id"])
    for d in view["distances"]:  # type: ignore[union-attr]
        d["text"] = texts.get(d["id"], d["id"])
    eng = service.engine()
    th = eng.thresholds()
    view["cutoff"] = round(th.cutoff, 4)
    view["margin_abs"] = round(th.margin, 4)
    view["features"] = eng.kind
    return view


@router.get("/match/{uid}/asr")
def asr(uid: str) -> dict[str, Any]:
    if not asr_compare.enabled():
        raise AppError(404, "asr_off")
    res = asr_compare.result(uid)
    if res is None:
        return {"text": None, "ms": None, "pending": True}
    return {"text": res["text"], "ms": res["ms"], "pending": False}


@router.post("/confirm")
async def confirm(
    audio: UploadFile = File(...),
    utterance_id: str | None = Form(None),
    phrase_id: str | None = Form(None),
    context: Literal["confirm", "retract"] = Form("confirm"),
) -> dict[str, Any]:
    data = await audio.read()
    return service.confirm(data, utterance_id, phrase_id, context)
