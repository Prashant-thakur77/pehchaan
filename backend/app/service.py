"""Application logic shared by the routers: samples on disk + DB rows + the in-memory engine, kept in step.

Safety: /api/confirm hands out a one-time token only when the answer is the user's own "haan" for a
specific (utterance, phrase). /api/events refuses to log, speak-log or alert without that token, so the
"never act without haan" rule holds at the API, not only in the browser.
"""

from __future__ import annotations

import logging
import secrets
import threading
import time
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import numpy as np

from . import alerts, audio, db, state
from .config import settings
from .engine import ConfirmNotReady, Engine, TeachMore, decide
from .errors import AppError

log = logging.getLogger("pehchaan.service")

TOKEN_TTL_S = 120
HELP_TEXT_HI = "मदद चाहिए (पहचान नहीं पाया)"
REDO_BELOW = 67

_engine: Engine | None = None
_engine_lock = threading.Lock()


@dataclass
class Token:
    utterance_id: str | None
    phrase_id: str
    expires: float


_tokens: dict[str, Token] = {}
_tokens_lock = threading.Lock()


# ---------------- engine lifecycle ----------------
def engine() -> Engine:
    global _engine
    with _engine_lock:
        if _engine is None:
            _engine = Engine(recent_dir=settings.data_dir / "recent")
        return _engine


def reset_engine() -> Engine:
    """A fresh engine (after import or demo reset); call load_all() next."""
    global _engine
    with _engine_lock:
        _engine = Engine(recent_dir=settings.data_dir / "recent")
        return _engine


def read_sample_wav(row: db.Row) -> np.ndarray:
    return audio.decode_wav((settings.data_dir / row["path"]).read_bytes())


def load_all() -> int:
    """Load every stored sample into the engine, then calibrate. Returns how many were loaded."""
    eng = engine()
    n = 0
    for p in db.list_phrases():
        eng.ensure_phrase(p["id"], p["system_role"])
    for s in db.list_samples():
        try:
            wav = audio.prepare(read_sample_wav(s))
        except (OSError, audio.AudioError):
            log.warning("sample %s is missing or unreadable; skipped", s["id"])
            continue
        role = None
        p = db.get_phrase(s["phrase_id"])
        if p:
            role = p["system_role"]
        eng.add_sample(s["phrase_id"], s["id"], s["source"], wav, role=role, created_at=s["created_at"])
        n += 1
    eng.recalibrate()
    return n


def require_ready() -> Engine:
    if not state.is_ready():
        raise AppError(503, "not_ready")
    return engine()


# ---------------- phrases ----------------
def phrase_json(p: db.Row) -> dict[str, Any]:
    eng = engine()
    cal = eng.cal
    conf = cal.confusions.get(p["id"]) or []
    texts = {r["id"]: r["text"] for r in db.list_phrases()} if conf else {}
    return {
        "id": p["id"],
        "text": p["text"],
        "sentence": p["sentence"] or "",
        "sentence_hi": p["sentence_hi"] or "",
        "urgent": bool(p["urgent"]),
        "kind": p["kind"] or "words",
        "icon": p.get("icon"),
        "is_system": bool(p["is_system"]),
        "system_role": p["system_role"],
        "samples": int(p.get("samples", db.count_samples(p["id"]))),
        "confirmed": int(p.get("confirmed", 0)),
        "self_recognition": cal.self_recognition.get(p["id"]),
        "confusion": (
            {"id": conf[0][0], "text": texts.get(conf[0][0], conf[0][0]), "d": round(conf[0][1], 4)} if conf else None
        ),
    }


def list_phrases() -> list[dict[str, Any]]:
    return [phrase_json(p) for p in db.list_phrases()]


def must_phrase(pid: str) -> db.Row:
    p = db.get_phrase(pid)
    if p is None:
        raise AppError(404, "not_found")
    return p


def delete_phrase(pid: str) -> None:
    p = must_phrase(pid)
    if p["is_system"]:
        raise AppError(409, "system_phrase")
    for s in db.list_samples(pid):
        (settings.data_dir / s["path"]).unlink(missing_ok=True)
    db.delete_phrase(pid)
    engine().remove_phrase(pid)
    engine().recalibrate_soon()


# ---------------- samples ----------------
def _store_wav(sid: str, wav: np.ndarray) -> str:
    settings.samples_dir.mkdir(parents=True, exist_ok=True)
    rel = f"samples/{sid}.wav"
    (settings.data_dir / rel).write_bytes(audio.to_wav_bytes(wav))
    return rel


def add_sample(pid: str, data: bytes) -> dict[str, Any]:
    p = must_phrase(pid)
    eng = require_ready()
    try:
        raw = audio.decode_wav(data)
    except audio.AudioError as exc:
        raise AppError(400, "bad_audio") from exc
    reason = audio.quality(raw)
    if reason:
        return {"ok": False, "reason": reason, "count": db.count_samples(pid)}
    sid = db.new_id(12)
    rel = _store_wav(sid, raw)
    db.add_sample(sid, pid, "enrol", rel, round(audio.speech_seconds(raw), 2))
    eng.add_sample(pid, sid, "enrol", audio.prepare(raw), role=p["system_role"])
    count = db.count_samples(pid)
    out: dict[str, Any] = {"ok": True, "count": count}
    if count >= 3:
        cal = eng.recalibrate()
        out["self_recognition"] = cal.self_recognition.get(pid)
    else:
        eng.recalibrate_soon()
    return out


def clear_samples(pid: str) -> None:
    must_phrase(pid)
    rows = db.list_samples(pid)
    db.delete_samples([r["id"] for r in rows])
    for r in rows:
        (settings.data_dir / r["path"]).unlink(missing_ok=True)
    engine().clear_phrase(pid)
    engine().recalibrate_soon()


def self_test(pid: str) -> dict[str, Any]:
    must_phrase(pid)
    sr, conf = require_ready().self_test(pid)
    texts = {r["id"]: r["text"] for r in db.list_phrases()}
    return {
        "self_recognition": sr,
        "redo": sr is not None and sr < REDO_BELOW,
        "nearest_confusions": [{"id": c, "text": texts.get(c, c), "d": round(d, 4)} for c, d in conf],
    }


# ---------------- match / confirm ----------------
def _decode(data: bytes) -> np.ndarray:
    try:
        return audio.decode_wav(data)
    except audio.AudioError as exc:
        raise AppError(400, "bad_audio") from exc


def candidate_json(pid: str, d: float, cutoff: float, rows: dict[str, db.Row]) -> dict[str, Any]:
    p = rows[pid]
    return {
        "id": pid,
        "text": p["text"],
        "sentence": p["sentence"] or "",
        "sentence_hi": p["sentence_hi"] or "",
        "urgent": bool(p["urgent"]),
        "kind": p["kind"] or "words",
        "score": round(d, 4),
        "pct": decide.pct(d, cutoff),
    }


def match(data: bytes) -> dict[str, Any]:
    """Recognise one utterance. The attempt is logged (no audio) before the result goes back."""
    eng = require_ready()
    raw = _decode(data)
    th = eng.thresholds()
    if audio.speech_seconds(raw) < audio.MIN_SPEECH_S:
        db.add_event("attempt", outcome="reject", source="too_short")
        return {
            "outcome": "reject",
            "reason": "too_short",
            "candidates": [],
            "utterance_id": None,
            "margin": 0.0,
            "cutoff": round(th.cutoff, 4),
            "timing": {},
        }
    if audio.voiced_fraction(raw) < audio.MIN_VOICED_MATCH:
        db.add_event("attempt", outcome="reject", source="not_speech")
        return {
            "outcome": "reject",
            "reason": "not_speech",
            "candidates": [],
            "utterance_id": None,
            "margin": 0.0,
            "cutoff": round(th.cutoff, 4),
            "timing": {},
        }
    caution = db.get_settings().get("caution", "santulit")
    try:
        uid, result, timing = eng.match_wav(audio.prepare(raw), caution)
    except TeachMore as exc:
        raise AppError(409, "teach_more") from exc
    rows = {p["id"]: p for p in db.list_phrases()}
    ranked = [(pid, d) for pid, d in result.ranked if pid in rows]
    db.add_event("attempt", outcome=result.outcome, top1=ranked[0][0] if ranked else None, utterance_id=uid)
    return {
        "outcome": result.outcome,
        "candidates": [candidate_json(pid, d, result.cutoff, rows) for pid, d in ranked[:3]],
        "utterance_id": uid,
        "margin": round(result.margin, 4),
        "margin_needed": round(result.margin_used, 4),
        "cutoff": round(result.cutoff, 4),
        "timing": timing,
    }


def confirm(data: bytes, utterance_id: str | None, phrase_id: str | None, context: str) -> dict[str, Any]:
    """Compare only with the user's own haan / nahi (and "galat tha" in the retract window)."""
    eng = require_ready()
    raw = _decode(data)
    if audio.speech_seconds(raw) < 0.15 or audio.voiced_fraction(raw) < audio.MIN_VOICED_CONFIRM:
        return {"answer": "unknown"}  # silence, hiss or noise is never a yes
    roles: tuple[str, ...] = ("haan", "nahi")
    if context == "retract" and eng.counts("sys-galat") >= 2:
        roles = ("haan", "nahi", "retract")
    try:
        ans = eng.confirm_wav(audio.prepare(raw), roles)
    except ConfirmNotReady as exc:
        raise AppError(409, "confirm_not_ready") from exc
    out: dict[str, Any] = {"answer": "galat" if ans == "retract" else ans}
    if ans == "haan" and context == "confirm" and phrase_id:
        out["token"] = issue_token(utterance_id, phrase_id)
    return out


def issue_token(utterance_id: str | None, phrase_id: str) -> str:
    tok = secrets.token_urlsafe(16)
    now = time.time()
    with _tokens_lock:
        for k in [k for k, t in _tokens.items() if t.expires < now]:
            del _tokens[k]
        _tokens[tok] = Token(utterance_id, phrase_id, now + TOKEN_TTL_S)
    return tok


def use_token(token: str | None, utterance_id: str | None, phrase_id: str) -> bool:
    if not token:
        return False
    with _tokens_lock:
        t = _tokens.pop(token, None)
    return (
        t is not None
        and t.expires >= time.time()
        and t.phrase_id == phrase_id
        and (t.utterance_id is None or t.utterance_id == utterance_id)
    )


# ---------------- events ----------------
def said(phrase_id: str, utterance_id: str | None, source: str, token: str | None) -> dict[str, Any]:
    """Log a confirmed phrase. Urgent ones raise a caregiver alert. The clip becomes a new template."""
    p = must_phrase(phrase_id)
    if p["is_system"]:
        raise AppError(400, "bad_request", "system phrases are not events")
    if not use_token(token, utterance_id, phrase_id):
        raise AppError(403, "needs_haan")
    eid = db.add_event("said", phrase_id=phrase_id, utterance_id=utterance_id, source=source)
    out: dict[str, Any] = {"id": eid, "urgent": bool(p["urgent"]), "learned": False}
    if p["urgent"]:
        alert = alerts.create(eid, p["sentence_hi"] or p["sentence"] or p["text"], urgent=True)
        out["alert_id"] = alert["id"]
    if utterance_id and source == "voice":
        out["learned"] = learn_from(utterance_id, phrase_id)
    return out


def learn_from(utterance_id: str, phrase_id: str) -> bool:
    """Adaptation: the confirmed clip becomes a 'confirmed' sample; the oldest confirmed above 6 goes."""
    eng = engine()
    r = eng.get_recent(utterance_id)
    if r is None:
        return False
    p = db.get_phrase(phrase_id)
    if p is None:
        return False
    sid = db.new_id(12)
    rel = _store_wav(sid, r.wav)
    db.add_sample(sid, phrase_id, "confirmed", rel, round(len(r.wav) / audio.SR, 2))
    removed = eng.add_sample(phrase_id, sid, "confirmed", r.wav, role=p["system_role"], feats=r.feats)
    for row in [db.get_sample(x) for x in removed]:
        if row:
            (settings.data_dir / row["path"]).unlink(missing_ok=True)
    db.delete_samples(removed)
    eng.recalibrate_soon()
    return True


def help_event() -> dict[str, Any]:
    eid = db.add_event("help", source="auto")
    alert = alerts.create(eid, HELP_TEXT_HI, urgent=False)
    return {"id": eid, "alert_id": alert["id"]}


def retract(eid: str) -> dict[str, Any]:
    ev = db.get_event(eid)
    if ev is None:
        raise AppError(404, "not_found")
    changed = db.retract_event(eid)
    alerts.retract(eid)
    return {"ok": True, "changed": changed}


def start_of_today() -> float:
    now = datetime.now().astimezone()
    return now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()


def today(days: int = 1) -> dict[str, Any]:
    """The log and digest since midnight (days=1), or for the last `days` days."""
    t0 = start_of_today() - (days - 1) * 86400
    evs = db.events_since(t0)
    counts: dict[str, dict[str, Any]] = {}
    for e in evs:
        if e["kind"] == "said" and e["state"] == "done" and e["phrase_id"]:
            c = counts.setdefault(e["phrase_id"], {"phrase_id": e["phrase_id"], "text": e["text"], "count": 0})
            c["count"] += 1
    return {
        "events": [
            {
                "id": e["id"],
                "kind": e["kind"],
                "text": e["text"] or (HELP_TEXT_HI if e["kind"] == "help" else ""),
                "urgent": bool(e["urgent"]),
                "at": e["at"],
                "state": e["state"],
                "alert_id": e["alert_id"],
            }
            for e in evs
        ],
        "digest": sorted(counts.values(), key=lambda c: -c["count"]),
        "attempts": db.attempt_counts(t0),
    }
