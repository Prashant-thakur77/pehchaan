"""Save a recording for the demo profile or the evaluation (used by the Debug page helpers).

POST /api/recordings  form: kind=demo|eval, label (phrase id), speaker, session  + WAV `audio`
  demo -> DATA_DIR/recordings/demo_clips/<label>.wav
  eval -> DATA_DIR/recordings/eval/<speaker>/session<n>/<label>/<k>.wav
GET  /api/recordings -> counts so the helper can show progress
"""

from __future__ import annotations

import re
from typing import Any, Literal

from fastapi import APIRouter, File, Form, UploadFile

from .. import audio
from ..config import settings
from ..errors import AppError

router = APIRouter(prefix="/api")

SAFE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,39}$")


def _root() -> Any:
    return settings.data_dir / "recordings"


@router.post("/recordings")
async def save_recording(
    audio_file: UploadFile = File(..., alias="audio"),
    kind: Literal["demo", "eval"] = Form(...),
    label: str = Form(...),
    speaker: str = Form("prashant"),
    session: int = Form(1),
) -> dict[str, Any]:
    if not SAFE.match(label) or not SAFE.match(speaker) or session not in (1, 2, 3):
        raise AppError(400, "bad_request", "label, speaker or session")
    data = await audio_file.read()
    try:
        wav = audio.decode_wav(data)
    except audio.AudioError as exc:
        raise AppError(400, "bad_audio") from exc
    reason = audio.quality(wav)
    if reason:
        return {"ok": False, "reason": reason}
    if kind == "demo":
        folder = _root() / "demo_clips"
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{label}.wav"
    else:
        folder = _root() / "eval" / speaker / f"session{session}" / label
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{len(list(folder.glob('*.wav'))) + 1}.wav"
    path.write_bytes(audio.to_wav_bytes(wav))
    count = len(list(folder.glob("*.wav"))) if kind == "eval" else 1
    return {"ok": True, "path": str(path.relative_to(settings.data_dir)), "count": count}


@router.get("/recordings")
def list_recordings() -> dict[str, Any]:
    root = _root()
    demo = sorted(p.stem for p in (root / "demo_clips").glob("*.wav")) if (root / "demo_clips").exists() else []
    ev: dict[str, int] = {}
    if (root / "eval").exists():
        for p in (root / "eval").glob("*/session*/*/*.wav"):
            key = "/".join(p.relative_to(root / "eval").parts[:3])
            ev[key] = ev.get(key, 0) + 1
    return {"demo": demo, "eval": ev}
