"""SQLite store (stdlib sqlite3). One short-lived connection per call keeps threads and timers safe."""

from __future__ import annotations

import sqlite3
import time
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from . import languages
from .config import settings

Row = dict[str, Any]

MIGRATIONS: list[str] = [
    """
    CREATE TABLE schema_version (v INTEGER);
    CREATE TABLE profile (id INTEGER PRIMARY KEY CHECK (id=1), speaker_name TEXT, caregiver_name TEXT,
      created_at REAL);
    CREATE TABLE phrases (id TEXT PRIMARY KEY, text TEXT NOT NULL, sentence TEXT, sentence_hi TEXT,
      urgent INTEGER DEFAULT 0, kind TEXT DEFAULT 'words', is_system INTEGER DEFAULT 0, system_role TEXT,
      sort INTEGER DEFAULT 0, created_at REAL);
    CREATE TABLE samples (id TEXT PRIMARY KEY, phrase_id TEXT REFERENCES phrases(id) ON DELETE CASCADE,
      source TEXT CHECK (source IN ('enrol','confirmed')), path TEXT, seconds REAL, created_at REAL);
    CREATE TABLE events (id TEXT PRIMARY KEY, kind TEXT, phrase_id TEXT, outcome TEXT, top1 TEXT,
      utterance_id TEXT, source TEXT, state TEXT DEFAULT 'done', at REAL);
    CREATE TABLE alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT, text TEXT, urgent INTEGER,
      state TEXT DEFAULT 'open', acked_by TEXT, acked_at REAL, escalated INTEGER DEFAULT 0, at REAL);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE INDEX idx_samples_phrase ON samples(phrase_id);
    CREATE INDEX idx_events_at ON events(at);
    """,
    """
    ALTER TABLE phrases ADD COLUMN icon TEXT;
    """,
]

SYSTEM_PHRASES: list[Row] = [
    {"id": "sys-haan", "text": "haan", "sentence": "", "system_role": "haan", "sort": -3},
    {"id": "sys-nahi", "text": "nahi", "sentence": "", "system_role": "nahi", "sort": -2},
    {"id": "sys-galat", "text": "galat tha", "sentence": "", "system_role": "retract", "sort": -1},
]

STARTER_PHRASES: list[Row] = [
    {
        "id": "paani",
        "text": "paani chahiye",
        "sentence": "Mujhe paani chahiye",
        "sentence_hi": "मुझे पानी चाहिए",
    },
    {
        "id": "dard",
        "text": "dard ho raha hai",
        "sentence": "Mujhe dard ho raha hai",
        "sentence_hi": "मुझे दर्द हो रहा है",
        "urgent": 1,
    },
    {
        "id": "bathroom",
        "text": "bathroom jaana hai",
        "sentence": "Mujhe bathroom jaana hai",
        "sentence_hi": "मुझे बाथरूम जाना है",
        "urgent": 1,
    },
    {
        "id": "madad",
        "text": "madad chahiye",
        "sentence": "Mujhe madad chahiye, jaldi aaiye",
        "sentence_hi": "मुझे मदद चाहिए, जल्दी आइए",
        "urgent": 1,
    },
    {
        "id": "bhookh",
        "text": "bhookh lagi hai",
        "sentence": "Mujhe bhookh lagi hai",
        "sentence_hi": "मुझे भूख लगी है",
    },
    {
        "id": "thand",
        "text": "thand lag rahi hai",
        "sentence": "Mujhe thand lag rahi hai",
        "sentence_hi": "मुझे ठंड लग रही है",
    },
    {
        "id": "karvat",
        "text": "karvat badlo",
        "sentence": "Meri karvat badal dijiye",
        "sentence_hi": "मेरी करवट बदल दीजिए",
    },
    {
        "id": "beta",
        "text": "beta ko bulao",
        "sentence": "Mere bete ko bula dijiye",
        "sentence_hi": "मेरे बेटे को बुला दीजिए",
        "urgent": 1,
    },
    {
        "id": "dawai",
        "text": "dawai ka time",
        "sentence": "Meri dawai ka time ho gaya",
        "sentence_hi": "मेरी दवाई का टाइम हो गया",
    },
    {"id": "tv", "text": "TV band karo", "sentence": "TV band kar dijiye", "sentence_hi": "टीवी बंद कर दीजिए"},
    {"id": "theek", "text": "theek hoon", "sentence": "Main theek hoon", "sentence_hi": "मैं ठीक हूँ"},
]

# Enrolment order: the six most important first.
PRIORITY = ["paani", "dard", "bathroom", "madad", "beta", "theek"]

DEFAULT_SETTINGS = {"caution": "santulit", "tts_rate": "0.8", "voice": "", "noise_suppression": "0", "language": "hi"}


def new_id(n: int = 10) -> str:
    return uuid.uuid4().hex[:n]


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(settings.db_path, timeout=10, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
    finally:
        conn.close()


def _rows(cur: sqlite3.Cursor) -> list[Row]:
    return [dict(r) for r in cur.fetchall()]


def _one(cur: sqlite3.Cursor) -> Row | None:
    r = cur.fetchone()
    return dict(r) if r else None


def migrate() -> int:
    """Apply pending migrations; returns the schema version."""
    with connect() as c:
        c.execute("PRAGMA journal_mode=WAL")
        has = c.execute("SELECT name FROM sqlite_master WHERE name='schema_version'").fetchone()
        v = 0
        if has:
            row = c.execute("SELECT MAX(v) AS v FROM schema_version").fetchone()
            v = row["v"] or 0
        for i, sql in enumerate(MIGRATIONS[v:], start=v + 1):
            c.executescript("BEGIN;" + sql + f"; INSERT INTO schema_version (v) VALUES ({i}); COMMIT;")
        return len(MIGRATIONS)


def wipe() -> None:
    """Delete every row (profile, phrases, samples, events, alerts, settings)."""
    with connect() as c:
        c.executescript(
            "BEGIN; DELETE FROM samples; DELETE FROM phrases; DELETE FROM events; DELETE FROM alerts;"
            " DELETE FROM settings; DELETE FROM profile; DELETE FROM sqlite_sequence WHERE name='alerts'; COMMIT;"
        )


# ---------------- profile ----------------
def get_profile() -> Row | None:
    with connect() as c:
        return _one(c.execute("SELECT speaker_name, caregiver_name, created_at FROM profile WHERE id=1"))


def set_profile(speaker: str, caregiver: str) -> bool:
    """Create or update the profile. Returns True if it was created now."""
    with connect() as c:
        c.execute("BEGIN IMMEDIATE")
        existed = c.execute("SELECT 1 FROM profile WHERE id=1").fetchone() is not None
        if existed:
            c.execute("UPDATE profile SET speaker_name=?, caregiver_name=? WHERE id=1", (speaker, caregiver))
        else:
            c.execute(
                "INSERT INTO profile (id, speaker_name, caregiver_name, created_at) VALUES (1,?,?,?)",
                (speaker, caregiver, time.time()),
            )
        c.execute("COMMIT")
        return not existed


def insert_starter_phrases(language: str = "hi") -> None:
    now = time.time()
    with connect() as c:
        c.execute("BEGIN IMMEDIATE")
        for p in SYSTEM_PHRASES:
            c.execute(
                "INSERT OR IGNORE INTO phrases (id, text, sentence, is_system, system_role, sort, created_at)"
                " VALUES (?,?,?,1,?,?,?)",
                (p["id"], p["text"], p["sentence"], p["system_role"], p["sort"], now),
            )
        for i, p in enumerate(STARTER_PHRASES):
            sort = PRIORITY.index(p["id"]) if p["id"] in PRIORITY else len(PRIORITY) + i
            text, sentence, local = p["text"], p["sentence"], p.get("sentence_hi")
            if language != "hi":  # other languages: their own phrase, an English sentence, their sentence spoken
                s = languages.starter(language, p["id"])
                if s:
                    text, sentence, local = s["text"], s["sentence"], s["sentence_local"]
            c.execute(
                "INSERT OR IGNORE INTO phrases (id, text, sentence, sentence_hi, urgent, kind, sort, created_at)"
                " VALUES (?,?,?,?,?,?,?,?)",
                (p["id"], text, sentence, local, p.get("urgent", 0), "words", sort, now),
            )
        c.execute("COMMIT")


# ---------------- phrases ----------------
PHRASE_COLS = "id, text, sentence, sentence_hi, urgent, kind, is_system, system_role, sort, created_at, icon"


def list_phrases() -> list[Row]:
    with connect() as c:
        rows = _rows(
            c.execute(
                f"SELECT {PHRASE_COLS}, (SELECT COUNT(*) FROM samples s WHERE s.phrase_id=p.id) AS samples,"
                " (SELECT COUNT(*) FROM samples s WHERE s.phrase_id=p.id AND s.source='confirmed') AS confirmed"
                " FROM phrases p ORDER BY sort, created_at"
            )
        )
    for r in rows:
        r["urgent"] = bool(r["urgent"])
        r["is_system"] = bool(r["is_system"])
    return rows


def get_phrase(pid: str) -> Row | None:
    with connect() as c:
        r = _one(c.execute(f"SELECT {PHRASE_COLS} FROM phrases WHERE id=?", (pid,)))
    if r:
        r["urgent"] = bool(r["urgent"])
        r["is_system"] = bool(r["is_system"])
    return r


def create_phrase(
    text: str, sentence: str, sentence_hi: str | None, urgent: bool, kind: str, icon: str | None = None
) -> str:
    pid = new_id(8)
    with connect() as c:
        top = c.execute("SELECT COALESCE(MAX(sort), 0) AS s FROM phrases").fetchone()["s"]
        c.execute(
            "INSERT INTO phrases (id, text, sentence, sentence_hi, urgent, kind, sort, created_at, icon)"
            " VALUES (?,?,?,?,?,?,?,?,?)",
            (pid, text, sentence, sentence_hi, int(urgent), kind, top + 1, time.time(), icon),
        )
    return pid


def update_phrase(pid: str, fields: Row) -> None:
    allowed = {k: v for k, v in fields.items() if k in ("text", "sentence", "sentence_hi", "urgent", "icon")}
    if not allowed:
        return
    if "urgent" in allowed:
        allowed["urgent"] = int(bool(allowed["urgent"]))
    sets = ", ".join(f"{k}=?" for k in allowed)
    with connect() as c:
        c.execute(f"UPDATE phrases SET {sets} WHERE id=?", (*allowed.values(), pid))


def delete_phrase(pid: str) -> None:
    with connect() as c:
        c.execute("DELETE FROM phrases WHERE id=?", (pid,))


# ---------------- samples ----------------
def add_sample(sid: str, pid: str, source: str, path: str, seconds: float, at: float | None = None) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO samples (id, phrase_id, source, path, seconds, created_at) VALUES (?,?,?,?,?,?)",
            (sid, pid, source, path, seconds, at or time.time()),
        )


def list_samples(pid: str | None = None) -> list[Row]:
    with connect() as c:
        if pid is None:
            return _rows(c.execute("SELECT * FROM samples ORDER BY created_at"))
        return _rows(c.execute("SELECT * FROM samples WHERE phrase_id=? ORDER BY created_at", (pid,)))


def get_sample(sid: str) -> Row | None:
    with connect() as c:
        return _one(c.execute("SELECT * FROM samples WHERE id=?", (sid,)))


def delete_samples(ids: list[str]) -> None:
    if not ids:
        return
    with connect() as c:
        c.execute(f"DELETE FROM samples WHERE id IN ({','.join('?' * len(ids))})", ids)


def count_samples(pid: str) -> int:
    with connect() as c:
        return int(c.execute("SELECT COUNT(*) AS n FROM samples WHERE phrase_id=?", (pid,)).fetchone()["n"])


# ---------------- events ----------------
def add_event(
    kind: str,
    phrase_id: str | None = None,
    outcome: str | None = None,
    top1: str | None = None,
    utterance_id: str | None = None,
    source: str | None = None,
) -> str:
    eid = new_id(12)
    with connect() as c:
        c.execute(
            "INSERT INTO events (id, kind, phrase_id, outcome, top1, utterance_id, source, state, at)"
            " VALUES (?,?,?,?,?,?,?,'done',?)",
            (eid, kind, phrase_id, outcome, top1, utterance_id, source, time.time()),
        )
    return eid


def get_event(eid: str) -> Row | None:
    with connect() as c:
        return _one(c.execute("SELECT * FROM events WHERE id=?", (eid,)))


def retract_event(eid: str) -> bool:
    with connect() as c:
        cur = c.execute("UPDATE events SET state='retracted' WHERE id=? AND state='done'", (eid,))
        return cur.rowcount == 1


def events_since(t0: float, kinds: tuple[str, ...] = ("said", "help")) -> list[Row]:
    with connect() as c:
        return _rows(
            c.execute(
                "SELECT e.id, e.kind, e.phrase_id, e.state, e.at, e.source, p.text, p.urgent,"
                " (SELECT a.id FROM alerts a WHERE a.event_id=e.id) AS alert_id"
                f" FROM events e LEFT JOIN phrases p ON p.id=e.phrase_id"
                f" WHERE e.at>=? AND e.kind IN ({','.join('?' * len(kinds))}) ORDER BY e.at DESC",
                (t0, *kinds),
            )
        )


def attempt_counts(t0: float) -> Row:
    with connect() as c:
        rows = _rows(
            c.execute(
                "SELECT outcome, COUNT(*) AS n FROM events WHERE kind='attempt' AND at>=? GROUP BY outcome",
                (t0,),
            )
        )
    return {r["outcome"]: r["n"] for r in rows}


# ---------------- alerts ----------------
def add_alert(event_id: str, text: str, urgent: bool) -> Row:
    with connect() as c:
        cur = c.execute(
            "INSERT INTO alerts (event_id, text, urgent, state, at) VALUES (?,?,?,'open',?)",
            (event_id, text, int(urgent), time.time()),
        )
        return _alert(_one(c.execute("SELECT * FROM alerts WHERE id=?", (cur.lastrowid,))))


def get_alert(aid: int) -> Row | None:
    with connect() as c:
        return _alert(_one(c.execute("SELECT * FROM alerts WHERE id=?", (aid,))))


def alert_for_event(eid: str) -> Row | None:
    with connect() as c:
        return _alert(_one(c.execute("SELECT * FROM alerts WHERE event_id=?", (eid,))))


def ack_alert_once(aid: int, by: str) -> tuple[Row | None, bool]:
    """First ack wins: only the call that moves the alert out of 'open' gets first=True."""
    with connect() as c:
        cur = c.execute(
            "UPDATE alerts SET state='acked', acked_by=?, acked_at=? WHERE id=? AND state='open'",
            (by, time.time(), aid),
        )
        first = cur.rowcount == 1
        return _alert(_one(c.execute("SELECT * FROM alerts WHERE id=?", (aid,)))), first


def claim_escalation(aid: int) -> Row | None:
    """Mark an open, not yet escalated alert as escalated. Returns it only for the one caller that did."""
    with connect() as c:
        cur = c.execute("UPDATE alerts SET escalated=1 WHERE id=? AND state='open' AND escalated=0", (aid,))
        if cur.rowcount != 1:
            return None
        return _alert(_one(c.execute("SELECT * FROM alerts WHERE id=?", (aid,))))


def retract_alert_for_event(eid: str) -> Row | None:
    with connect() as c:
        c.execute("UPDATE alerts SET state='retracted' WHERE event_id=? AND state!='retracted'", (eid,))
        return _alert(_one(c.execute("SELECT * FROM alerts WHERE event_id=?", (eid,))))


def alerts_after(aid: int, limit: int = 100) -> list[Row]:
    with connect() as c:
        rows = _rows(c.execute("SELECT * FROM alerts WHERE id>? ORDER BY id LIMIT ?", (aid, limit)))
    return [a for a in (_alert(r) for r in rows) if a]


def open_urgent_alerts() -> list[Row]:
    with connect() as c:
        rows = _rows(c.execute("SELECT * FROM alerts WHERE state='open' AND urgent=1 AND escalated=0"))
    return [a for a in (_alert(r) for r in rows) if a]


def _alert(r: Row | None) -> Row | None:
    if r is None:
        return None
    r["urgent"] = bool(r["urgent"])
    r["escalated"] = bool(r["escalated"])
    return r


# ---------------- settings ----------------
def get_settings() -> dict[str, str]:
    with connect() as c:
        rows = _rows(c.execute("SELECT key, value FROM settings"))
    out = dict(DEFAULT_SETTINGS)
    out.update({r["key"]: r["value"] for r in rows})
    return out


def set_setting(key: str, value: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (key, value),
        )
