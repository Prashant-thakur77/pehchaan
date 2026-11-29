"""Recognition engine facade. Everything under engine/ is plain Python + numpy (no web framework).

The Engine keeps the in-memory template store, the per-user calibration and the recent-utterance buffer,
and exposes the few operations the API needs: add a sample, match, confirm, self-test, engine view.
"""

from __future__ import annotations

import json
import logging
import threading
import time
import uuid
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .. import audio
from ..config import settings
from . import augment, calibrate, decide, dtw, features
from .decide import ConfirmNotReady, MatchResult, TeachMore, Thresholds
from .templates import Sample, TemplateStore

log = logging.getLogger("pehchaan.engine")

RECENT_MAX = 20
RECENT_TTL_S = 300

__all__ = ["Engine", "ConfirmNotReady", "TeachMore", "MatchResult", "Thresholds", "base_thresholds"]


def base_thresholds(kind: str) -> Thresholds:
    """Built-in defaults < results.json thresholds (fitted on real recordings) < CUTOFF_DEFAULT / MARGIN_ABS."""
    base = dict(decide.DEFAULTS[kind])
    try:
        results = json.loads(Path(settings.results_path).read_text(encoding="utf-8"))
        fitted = (results.get("thresholds") or {}).get(kind) or {}
        if fitted.get("fitted_on_synthetic"):
            fitted = {}  # thresholds fitted on synthetic voices are reported, never used by the app
        for key in ("cutoff", "margin"):
            if isinstance(fitted.get(key), int | float):
                base[key] = float(fitted[key])
    except (OSError, ValueError):
        pass
    if settings.cutoff_env is not None:
        base["cutoff"] = settings.cutoff_env
    if settings.margin_env is not None:
        base["margin"] = settings.margin_env
    return Thresholds(cutoff=base["cutoff"], margin=base["margin"])


@dataclass
class Recent:
    wav: np.ndarray
    feats: np.ndarray
    ranked: list[tuple[str, float]]
    at: float
    timing: dict[str, int]


class Engine:
    def __init__(
        self,
        kind: str | None = None,
        mode: str | None = None,
        use_augment: bool | None = None,
        recent_dir: Path | None = None,
    ) -> None:
        self.kind = kind or features.active_kind()
        self.mode = mode or settings.phrase_score
        self.use_augment = settings.augment if use_augment is None else use_augment
        self.base = base_thresholds(self.kind)
        self.store = TemplateStore()
        self.cal = calibrate.fallback(self.base.cutoff)
        self.lock = threading.RLock()
        self.recent: OrderedDict[str, Recent] = OrderedDict()
        self.recent_dir = recent_dir
        self._recal_event = threading.Event()
        self._recal_thread: threading.Thread | None = None

    # ---------------- thresholds ----------------
    def thresholds(self) -> Thresholds:
        return Thresholds(cutoff=self.cal.cutoff_user, margin=self.base.margin)

    # ---------------- samples ----------------
    def feats(self, wav: np.ndarray) -> np.ndarray:
        return features.extract_features(wav, self.kind)

    def add_sample(
        self,
        phrase_id: str,
        sample_id: str,
        source: str,
        wav: np.ndarray,
        role: str | None = None,
        created_at: float | None = None,
        feats: np.ndarray | None = None,
    ) -> list[str]:
        """Add one real sample (+ synthetic copies of enrol samples). Returns confirmed ids rotated out."""
        f = feats if feats is not None else self.feats(wav)
        extra: list[Sample] = []
        if self.use_augment and source == "enrol":
            for k, syn in enumerate(augment.synthetic(wav)):
                extra.append(Sample(f"{sample_id}~{k}", "synthetic", self.feats(syn), 0.0, sample_id))
        with self.lock:
            p = self.store.phrases.get(phrase_id) or self.store.ensure(phrase_id, role)
            if role is not None:
                p.role = role
            self.store.add(phrase_id, Sample(sample_id, source, f, created_at or time.time()))
            for s in extra:
                self.store.add(phrase_id, s)
            removed = self.store.rotate_confirmed(phrase_id) if source == "confirmed" else []
            self.store.rebuild_average(phrase_id)
        return removed

    def ensure_phrase(self, phrase_id: str, role: str | None = None) -> None:
        with self.lock:
            self.store.ensure(phrase_id, role)

    def clear_phrase(self, phrase_id: str) -> None:
        with self.lock:
            self.store.clear(phrase_id)

    def remove_phrase(self, phrase_id: str) -> None:
        with self.lock:
            self.store.remove_phrase(phrase_id)

    def reset(self) -> None:
        with self.lock:
            self.store = TemplateStore()
            self.cal = calibrate.fallback(self.base.cutoff)
            self.recent.clear()

    def counts(self, phrase_id: str) -> int:
        p = self.store.phrases.get(phrase_id)
        return len(p.real()) if p else 0

    # ---------------- calibration ----------------
    def recalibrate(self) -> calibrate.Calibration:
        """Leave-one-out on a snapshot, so matching never waits for it; only the swap takes the lock."""
        with self.lock:
            snap = self.store.snapshot()
        cal = calibrate.loo(snap, self.base.cutoff, self.mode)
        with self.lock:
            self.cal = cal
        return cal

    def recalibrate_soon(self) -> None:
        """Recalibrate in one background thread; bursts of new samples collapse into one run."""
        self._recal_event.set()
        if self._recal_thread is None or not self._recal_thread.is_alive():
            self._recal_thread = threading.Thread(target=self._recal_loop, daemon=True, name="recalibrate")
            self._recal_thread.start()

    def _recal_loop(self) -> None:
        while self._recal_event.is_set():
            self._recal_event.clear()
            try:
                self.recalibrate()
            except Exception:  # keep the old calibration; the next sample triggers another try
                log.exception("recalibration failed")

    def wait_calibrated(self, timeout: float = 30.0) -> None:
        t = self._recal_thread
        if t is not None:
            t.join(timeout)

    # ---------------- matching ----------------
    def match_wav(self, wav: np.ndarray, caution: str = "santulit") -> tuple[str, MatchResult, dict[str, int]]:
        t0 = time.perf_counter()
        f = self.feats(wav)
        t1 = time.perf_counter()
        with self.lock:
            result = decide.match(f, self.store, self.thresholds(), caution, self.mode)
        t2 = time.perf_counter()
        timing = {
            "features_ms": round(1000 * (t1 - t0)),
            "dtw_ms": round(1000 * (t2 - t1)),
            "total_ms": round(1000 * (t2 - t0)),
        }
        uid = uuid.uuid4().hex[:12]
        self.remember(uid, wav, f, result.ranked, timing)
        return uid, result, timing

    def confirm_wav(self, wav: np.ndarray, roles: tuple[str, ...] = ("haan", "nahi")) -> str:
        f = self.feats(wav)
        with self.lock:
            return decide.answer(f, self.store, self.thresholds(), roles, self.mode)

    def self_test(self, phrase_id: str) -> tuple[int | None, list[tuple[str, float]]]:
        cal = self.recalibrate()
        return cal.self_recognition.get(phrase_id), cal.confusions.get(phrase_id, [])

    # ---------------- recent utterances ----------------
    def remember(
        self,
        uid: str,
        wav: np.ndarray,
        f: np.ndarray,
        ranked: list[tuple[str, float]],
        timing: dict[str, int],
    ) -> None:
        now = time.time()
        with self.lock:
            self.recent[uid] = Recent(wav, f, ranked, now, timing)
            self._expire(now)
        if self.recent_dir is not None:
            self.recent_dir.mkdir(parents=True, exist_ok=True)
            (self.recent_dir / f"{uid}.wav").write_bytes(audio.to_wav_bytes(wav))
            self._expire_disk(now)

    def _expire(self, now: float) -> None:
        while self.recent and (
            len(self.recent) > RECENT_MAX or now - next(iter(self.recent.values())).at > RECENT_TTL_S
        ):
            self.recent.popitem(last=False)

    def _expire_disk(self, now: float) -> None:
        assert self.recent_dir is not None
        files = sorted(self.recent_dir.glob("*.wav"), key=lambda p: p.stat().st_mtime)
        for i, p in enumerate(files):
            if len(files) - i > RECENT_MAX or now - p.stat().st_mtime > RECENT_TTL_S:
                p.unlink(missing_ok=True)

    def get_recent(self, uid: str) -> Recent | None:
        """From memory, or (after a restart) from the temp WAV on disk while it is younger than 5 min."""
        now = time.time()
        with self.lock:
            self._expire(now)
            r = self.recent.get(uid)
        if r is not None:
            return r
        if self.recent_dir is None or not uid.isalnum():
            return None
        path = self.recent_dir / f"{uid}.wav"
        if not path.exists() or now - path.stat().st_mtime > RECENT_TTL_S:
            return None
        wav = audio.decode_wav(path.read_bytes())
        f = self.feats(wav)
        with self.lock:
            ready = self.store.ready(2)
            ranked = decide.rank(f, ready, self.mode) if ready else []
            r = Recent(wav, f, ranked, path.stat().st_mtime, {})
            self.recent[uid] = r
        return r

    def engine_view(self, uid: str) -> dict[str, object] | None:
        """Waveform, alignment pictures for the top 2 phrases and every phrase distance."""
        r = self.get_recent(uid)
        if r is None:
            return None
        align = []
        with self.lock:
            for pid, _ in r.ranked[:2]:
                p = self.store.phrases.get(pid)
                if p is None or not p.real():
                    continue
                best = min(p.real(), key=lambda s: dtw.dist(r.feats, s.feats))
                align.append({"phrase_id": pid, **dtw.alignment(r.feats, best.feats)})
        return {
            "peaks": audio.peaks(r.wav, 64),
            "frames": int(r.feats.shape[0]),
            "seconds": round(len(r.wav) / audio.SR, 2),
            "align": align,
            "distances": [{"id": pid, "d": round(d, 4)} for pid, d in r.ranked],
            "timing": r.timing,
        }

    # ---------------- warm-up ----------------
    def warm_up(self) -> None:
        """Run the whole path once so numba compiles and the model loads before the first real clip."""
        t0 = time.perf_counter()
        noise = (np.random.default_rng(0).standard_normal(16000) * 0.01).astype(np.float32)
        f = self.feats(audio.prepare(noise))
        dtw.dist(f, f)
        dtw.alignment(f, f)
        log.info("warm-up %.1f s (%s)", time.perf_counter() - t0, self.kind)
