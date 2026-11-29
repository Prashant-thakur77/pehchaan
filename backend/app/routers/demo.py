"""No-mic demo: the bundled held-out clips (and haan/nahi clips), and reloading the demo profile."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from fastapi.responses import FileResponse

from .. import lifecycle, seed
from ..config import settings
from ..errors import AppError

router = APIRouter(prefix="/api")


@router.get("/samples/demo")
def demo_samples() -> dict[str, Any]:
    return seed.demo_clips()


@router.get("/samples/demo/{cid}/audio")
def demo_audio(cid: str) -> FileResponse:
    rel = seed.demo_clip_path(cid)
    root = settings.seed_dir.resolve()
    path = (root / rel).resolve() if rel else None
    if path is None or root not in path.parents or not path.exists():
        raise AppError(404, "not_found")
    return FileResponse(path, media_type="audio/wav")


@router.post("/demo/reset")
def demo_reset() -> dict[str, Any]:
    m = seed.manifest()
    if m is None:
        raise AppError(404, "not_found", "no bundled demo profile")
    seed.clear_data()
    n = seed.load(m)
    lifecycle.load_engine()
    return {"ok": True, "samples": n, "synthetic": bool(m.get("synthetic"))}
