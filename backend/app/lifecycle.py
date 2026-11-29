"""Startup and shutdown: migrate the DB, seed if empty, load templates in the background, warm up."""

from __future__ import annotations

import logging
import threading
import time
from types import ModuleType

from . import alerts, db, seed, service, state
from .routers import alerts as alerts_router
from .routers import config, events, export, match, phrases, profile, proof, recordings, samples, tts, ws
from .routers import demo as demo_router

log = logging.getLogger("pehchaan.lifecycle")


def routers() -> list[ModuleType]:
    """Every API router except health (main.py adds it last)."""
    return [
        profile,
        phrases,
        samples,
        match,
        events,
        alerts_router,
        demo_router,
        proof,
        export,
        tts,
        config,
        recordings,
        ws,
    ]


def load_engine() -> None:
    """Load every stored sample into a fresh engine and warm it up; health.ready turns true after."""
    state.set_ready(False)
    t0 = time.perf_counter()
    try:
        eng = service.reset_engine()
        eng.warm_up()
        n = service.load_all()
        log.info("engine ready: %d samples, %s features, %.1f s", n, eng.kind, time.perf_counter() - t0)
    except Exception:
        log.exception("engine failed to load")
    finally:
        state.set_ready(True)


def boot(background: bool = True) -> None:
    db.migrate()
    if db.get_profile() is None:
        seed.load_if_present()
    alerts.resume_all()
    if background:
        threading.Thread(target=load_engine, daemon=True, name="load-engine").start()
    else:
        load_engine()


async def startup() -> None:
    boot(background=True)


async def shutdown() -> None:
    alerts.cancel_all()
    log.info("stopped")
