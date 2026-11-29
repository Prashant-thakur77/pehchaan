"""Caregiver alerts: stored first, then pushed; first ack wins; urgent alerts escalate once if unacked;
retracted alerts are updated and pushed; a reconnecting screen replays everything after its last id."""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from typing import Any

from . import db
from .config import settings

log = logging.getLogger("pehchaan.alerts")

Message = dict[str, Any]


class Hub:
    """Fan-out to every connected caregiver screen. publish() is safe from any thread."""

    def __init__(self) -> None:
        self._subs: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue[Message]]] = set()
        self._lock = threading.Lock()

    def subscribe(self) -> asyncio.Queue[Message]:
        q: asyncio.Queue[Message] = asyncio.Queue(maxsize=500)
        with self._lock:
            self._subs.add((asyncio.get_running_loop(), q))
        return q

    def unsubscribe(self, q: asyncio.Queue[Message]) -> None:
        with self._lock:
            self._subs = {s for s in self._subs if s[1] is not q}

    def publish(self, msg: Message) -> None:
        with self._lock:
            subs = list(self._subs)
        for loop, q in subs:
            try:
                loop.call_soon_threadsafe(_put, q, msg)
            except RuntimeError:  # loop closed: the screen went away
                self.unsubscribe(q)

    @property
    def count(self) -> int:
        return len(self._subs)


def _put(q: asyncio.Queue[Message], msg: Message) -> None:
    if q.full():
        q.get_nowait()
    q.put_nowait(msg)


hub = Hub()
_timers: dict[int, threading.Timer] = {}
_timers_lock = threading.Lock()


HELP_SUB = "Help needed (could not recognise)"


def sub_text(event_id: str) -> str:
    """The second line under the Hindi alert text: the phrase's Roman sentence (or the help line)."""
    ev = db.get_event(event_id)
    if ev is None:
        return ""
    if ev["kind"] == "help":
        return HELP_SUB
    p = db.get_phrase(ev["phrase_id"]) if ev["phrase_id"] else None
    return (p["sentence"] or p["text"]) if p else ""


def message(kind: str, a: db.Row) -> Message:
    return {
        "type": kind,
        "id": a["id"],
        "event_id": a["event_id"],
        "text": a["text"],
        "sub": sub_text(a["event_id"]),
        "urgent": bool(a["urgent"]),
        "at": a["at"],
        "state": a["state"],
        "escalated": bool(a["escalated"]),
        "acked_by": a["acked_by"],
    }


def create(event_id: str, text: str, urgent: bool) -> db.Row:
    alert = db.add_alert(event_id, text, urgent)  # stored before anyone is told
    hub.publish(message("alert", alert))
    if urgent:
        _schedule(alert["id"], settings.escalate_s)
    return alert


def _schedule(aid: int, delay: float) -> None:
    t = threading.Timer(max(0.0, delay), _escalate, args=(aid,))
    t.daemon = True
    with _timers_lock:
        old = _timers.pop(aid, None)
        if old:
            old.cancel()
        _timers[aid] = t
    t.start()


def _escalate(aid: int) -> None:
    with _timers_lock:
        _timers.pop(aid, None)
    a = db.claim_escalation(aid)  # only one caller can move it; acked or retracted alerts never escalate
    if a is not None:
        log.info("alert %s escalated", aid)
        hub.publish(message("escalate", a))


def ack(aid: int, by: str) -> tuple[db.Row | None, bool]:
    a, first = db.ack_alert_once(aid, by)
    if a is not None and first:
        _cancel(aid)
        hub.publish(message("update", a))
    return a, first


def retract(event_id: str) -> db.Row | None:
    a = db.retract_alert_for_event(event_id)
    if a is not None:
        _cancel(a["id"])
        hub.publish(message("update", a))
    return a


def _cancel(aid: int) -> None:
    with _timers_lock:
        t = _timers.pop(aid, None)
    if t:
        t.cancel()


def since(aid: int) -> list[Message]:
    return [message("alert", a) for a in db.alerts_after(aid)]


def resume_all() -> None:
    """After a restart, open urgent alerts keep their escalation deadline."""
    now = time.time()
    for a in db.open_urgent_alerts():
        _schedule(a["id"], a["at"] + settings.escalate_s - now)


def cancel_all() -> None:
    with _timers_lock:
        timers = list(_timers.values())
        _timers.clear()
    for t in timers:
        t.cancel()
