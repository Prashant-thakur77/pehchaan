"""Optional server-side Hindi voice (TTS=piper) for browsers without a Hindi voice.

Uses the piper package and a voice baked into MODEL_DIR/piper/ at build time; off otherwise.
"""

from __future__ import annotations

import io
import logging
import threading
import wave
from pathlib import Path
from typing import Any

from ..config import settings

log = logging.getLogger("pehchaan.tts")

_voice: dict[str, Any] = {}
_lock = threading.Lock()


def _voice_path() -> Path | None:
    d = settings.model_dir / "piper"
    found = sorted(d.glob("*.onnx")) if d.exists() else []
    return found[0] if found else None


def available() -> bool:
    if settings.tts != "piper" or _voice_path() is None:
        return False
    try:
        import piper  # noqa: F401
    except ImportError:
        return False
    return True


def synthesize(text: str) -> bytes:
    from piper import PiperVoice

    with _lock:
        if "v" not in _voice:
            path = _voice_path()
            assert path is not None
            _voice["v"] = PiperVoice.load(str(path))
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            _voice["v"].synthesize_wav(text, w)
    return buf.getvalue()
