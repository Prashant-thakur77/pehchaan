"""Process-wide readiness flag, set once templates are loaded and the engine is warm."""

from __future__ import annotations

import threading

_ready = threading.Event()


def is_ready() -> bool:
    return _ready.is_set()


def set_ready(value: bool) -> None:
    if value:
        _ready.set()
    else:
        _ready.clear()
