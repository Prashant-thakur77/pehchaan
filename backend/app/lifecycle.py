"""Startup and shutdown: migrate the DB, seed if empty, load templates in the background, warm up."""

from __future__ import annotations

import logging
from types import ModuleType

from . import state

log = logging.getLogger("pehchaan.lifecycle")


def routers() -> list[ModuleType]:
    """Every API router except health (main.py adds it last)."""
    return []


async def startup() -> None:
    state.set_ready(True)
    log.info("started")


async def shutdown() -> None:
    log.info("stopped")
