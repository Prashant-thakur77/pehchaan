"""The bundled demo profile in backend/seed/: loaded on an empty DB, and again by POST /api/demo/reset.

seed.json: {profile, phrases:[{id, text, sentence, sentence_hi, urgent, kind, system_role, samples:[file]}],
            demo_clips:[{id, label, file, expect, answer}], haan_clip, nahi_clip, synthetic}
"""

from __future__ import annotations

import json
import logging
import shutil
import time
from typing import Any

from . import audio, db
from .config import settings

log = logging.getLogger("pehchaan.seed")


def manifest() -> dict[str, Any] | None:
    path = settings.seed_dir / "seed.json"
    if not path.exists():
        return None
    try:
        data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    except ValueError:
        log.error("seed.json is not valid JSON")
        return None
    return data


def clear_data() -> None:
    db.wipe()
    shutil.rmtree(settings.samples_dir, ignore_errors=True)
    shutil.rmtree(settings.data_dir / "recent", ignore_errors=True)


def load(m: dict[str, Any]) -> int:
    """Write the seed into an empty DB + DATA_DIR/samples. Returns the number of samples."""
    prof = m.get("profile") or {}
    db.set_profile(prof.get("speaker_name", "Demo"), prof.get("caregiver_name", ""))
    db.insert_starter_phrases()
    existing = {p["id"] for p in db.list_phrases()}
    settings.samples_dir.mkdir(parents=True, exist_ok=True)
    n = 0
    t = time.time()
    for p in m.get("phrases", []):
        pid = p.get("id") or db.new_id(8)
        if pid not in existing:
            with db.connect() as c:
                c.execute(
                    "INSERT INTO phrases (id, text, sentence, sentence_hi, urgent, kind, sort, created_at)"
                    " VALUES (?,?,?,?,?,?,?,?)",
                    (
                        pid,
                        p["text"],
                        p.get("sentence", ""),
                        p.get("sentence_hi"),
                        int(p.get("urgent", 0)),
                        p.get("kind", "words"),
                        100 + n,
                        t,
                    ),
                )
            existing.add(pid)
        else:
            db.update_phrase(pid, {k: p[k] for k in ("text", "sentence", "sentence_hi", "urgent") if k in p})
        for k, f in enumerate(p.get("samples", [])):
            src = settings.seed_dir / f
            if not src.exists():
                log.warning("seed sample %s missing", f)
                continue
            sid = db.new_id(12)
            rel = f"samples/{sid}.wav"
            shutil.copyfile(src, settings.data_dir / rel)
            secs = audio.speech_seconds(audio.decode_wav(src.read_bytes()))
            db.add_sample(sid, pid, "enrol", rel, round(secs, 2), t + k)
            n += 1
    log.info("seed loaded: %d samples%s", n, " (SYNTHETIC)" if m.get("synthetic") else "")
    return n


def load_if_present() -> bool:
    m = manifest()
    if m is None:
        return False
    clear_data()
    load(m)
    return True


def demo_clips() -> dict[str, Any]:
    m = manifest() or {}
    clips = [
        {
            "id": c["id"],
            "label": c.get("label", c["id"]),
            "label_hi": c.get("label_hi", ""),
            "expect": c.get("expect"),
            "answer": c.get("answer", "haan"),
            "then": c.get("then"),
            "url": f"/api/samples/demo/{c['id']}/audio",
        }
        for c in m.get("demo_clips", [])
    ]
    out: dict[str, Any] = {"clips": clips, "synthetic": bool(m.get("synthetic"))}
    for key in ("haan_clip", "nahi_clip", "galat_clip"):
        if m.get(key):
            out[key.replace("_clip", "_url")] = f"/api/samples/demo/{key.replace('_clip', '')}/audio"
    return out


def demo_clip_path(cid: str) -> str | None:
    m = manifest() or {}
    if cid in ("haan", "nahi", "galat") and m.get(f"{cid}_clip"):
        return str(m[f"{cid}_clip"])
    for c in m.get("demo_clips", []):
        if c["id"] == cid:
            return str(c["file"])
    return None
