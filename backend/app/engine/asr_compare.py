"""What a normal voice assistant hears: whisper-small (Hindi), local, one background worker.

Display only: it never takes part in a decision. Off unless COMPARE_ASR=1 and the model is baked in.
"""

from __future__ import annotations

import logging
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import numpy as np

from ..config import settings

log = logging.getLogger("pehchaan.asr")

MODEL_SUBDIR = "whisper-small"
KEEP = 50

_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="asr")
_results: OrderedDict[str, dict[str, Any]] = OrderedDict()
_lock = threading.Lock()
_model: dict[str, Any] = {}


def enabled() -> bool:
    return settings.compare_asr and (settings.model_dir / MODEL_SUBDIR / "config.json").exists()


def _load() -> dict[str, Any]:
    if not _model:
        import torch
        from transformers import WhisperForConditionalGeneration, WhisperProcessor

        path = settings.model_dir / MODEL_SUBDIR
        _model.update(
            torch=torch,
            proc=WhisperProcessor.from_pretrained(path, local_files_only=True),
            model=WhisperForConditionalGeneration.from_pretrained(path, local_files_only=True).eval(),
        )
        log.info("whisper-small loaded")
    return _model


def transcribe(wav: np.ndarray, language: str = "hi") -> str:
    m = _load()
    with m["torch"].no_grad():
        f = m["proc"]([wav], sampling_rate=16000, return_tensors="pt").input_features
        ids = m["model"].generate(f, language=language, task="transcribe", max_new_tokens=40)
    return str(m["proc"].batch_decode(ids, skip_special_tokens=True)[0]).strip()


def _job(uid: str, wav: np.ndarray, language: str) -> None:
    t0 = time.perf_counter()
    try:
        text = transcribe(wav, language)
    except Exception:  # display-only feature: a failure must never affect matching
        log.exception("comparison transcript failed")
        text = ""
    with _lock:
        _results[uid] = {"text": text, "ms": round(1000 * (time.perf_counter() - t0))}
        while len(_results) > KEEP:
            _results.popitem(last=False)


def submit(uid: str, wav: np.ndarray, language: str = "hi") -> None:
    if enabled():
        _pool.submit(_job, uid, wav, language)


def result(uid: str) -> dict[str, Any] | None:
    with _lock:
        return _results.get(uid)
