"""Export the whole profile as a zip (manifest.json + samples/*.wav) and import it back."""

from __future__ import annotations

import io
import json
import time
import zipfile
from typing import Any

from fastapi import APIRouter, File, UploadFile
from fastapi.responses import Response

from .. import audio, db, lifecycle, seed
from ..config import settings
from ..errors import AppError

router = APIRouter(prefix="/api")

FORMAT = "pehchaan-profile/1"
MAX_ZIP = 200 * 1024 * 1024


@router.get("/export")
def export() -> Response:
    buf = io.BytesIO()
    samples = db.list_samples()
    manifest = {
        "format": FORMAT,
        "exported_at": time.time(),
        "profile": db.get_profile(),
        "settings": db.get_settings(),
        "phrases": db.list_phrases(),
        "samples": [
            {
                "id": s["id"],
                "phrase_id": s["phrase_id"],
                "source": s["source"],
                "seconds": s["seconds"],
                "created_at": s["created_at"],
                "file": f"samples/{s['id']}.wav",
            }
            for s in samples
        ],
    }
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=1))
        for s in samples:
            path = settings.data_dir / s["path"]
            if path.exists():
                z.write(path, f"samples/{s['id']}.wav")
    return Response(
        buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="pehchaan-profile.zip"'},
    )


def _validate(z: zipfile.ZipFile) -> dict[str, Any]:
    try:
        m: dict[str, Any] = json.loads(z.read("manifest.json"))
    except (KeyError, ValueError) as exc:
        raise AppError(400, "bad_import", "manifest.json missing or invalid") from exc
    if m.get("format") != FORMAT or not isinstance(m.get("phrases"), list) or not isinstance(m.get("samples"), list):
        raise AppError(400, "bad_import", "unknown format")
    names = set(z.namelist())
    phrase_ids = {p.get("id") for p in m["phrases"]}
    for s in m["samples"]:
        if s.get("file") not in names or s.get("phrase_id") not in phrase_ids:
            raise AppError(400, "bad_import", f"sample {s.get('id')} has no audio or phrase")
        if s.get("source") not in ("enrol", "confirmed"):
            raise AppError(400, "bad_import", "bad sample source")
        try:
            audio.decode_wav(z.read(s["file"]))
        except audio.AudioError as exc:
            raise AppError(400, "bad_import", f"{s['file']} is not a WAV") from exc
    return m


@router.post("/import")
async def import_profile(file: UploadFile = File(...)) -> dict[str, Any]:
    data = await file.read()
    if len(data) > MAX_ZIP:
        raise AppError(400, "bad_import", "file too large")
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise AppError(400, "bad_import", "not a zip") from exc
    m = _validate(z)
    seed.clear_data()
    prof = m.get("profile") or {}
    db.set_profile(prof.get("speaker_name") or "—", prof.get("caregiver_name") or "")
    with db.connect() as c:
        c.execute("BEGIN IMMEDIATE")
        for p in m["phrases"]:
            c.execute(
                "INSERT INTO phrases (id, text, sentence, sentence_hi, urgent, kind, is_system, system_role, sort,"
                " created_at, icon) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (
                    p["id"],
                    p["text"],
                    p.get("sentence"),
                    p.get("sentence_hi"),
                    int(bool(p.get("urgent"))),
                    p.get("kind") or "words",
                    int(bool(p.get("is_system"))),
                    p.get("system_role"),
                    int(p.get("sort") or 0),
                    p.get("created_at") or time.time(),
                    p.get("icon"),
                ),
            )
        c.execute("COMMIT")
    db.insert_starter_phrases()  # restores the system phrases if the file lacked them
    for k, v in (m.get("settings") or {}).items():
        if k in db.DEFAULT_SETTINGS:
            db.set_setting(k, str(v))
    settings.samples_dir.mkdir(parents=True, exist_ok=True)
    for s in m["samples"]:
        rel = f"samples/{s['id']}.wav"
        (settings.data_dir / rel).write_bytes(z.read(s["file"]))
        db.add_sample(s["id"], s["phrase_id"], s["source"], rel, float(s.get("seconds") or 0), s.get("created_at"))
    lifecycle.load_engine()
    return {"ok": True, "phrases": len(m["phrases"]), "samples": len(m["samples"])}
