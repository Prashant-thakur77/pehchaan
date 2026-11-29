"""Shared evaluation code: load sessions, build the real Engine from session 1, run session 2 through it,
and simulate the voice flow (read-back -> the speaker's own recorded haan / nahi) to count outcomes.

Data layout (git-ignored): eval/private/<speaker>/session1|session2/<phrase id>/*.wav
Phrase ids are the app's ids (paani, dard, ..., sys-haan, sys-nahi). Folders in session 2 that are not
taught in session 1 are words never enrolled (used by the reject test). Speakers named synth-* are SYNTHETIC.
"""

from __future__ import annotations

import hashlib
import json
import pickle
import os
import sys
import tempfile
import time
from dataclasses import dataclass, field
from itertools import cycle
from pathlib import Path
from typing import Any

import numpy as np

EVAL = Path(__file__).resolve().parent
ROOT = EVAL.parent
PRIVATE = EVAL / "private"
RESULTS = EVAL / "results.json"

# Run the app's own engine (not a re-implementation): import it from backend/.
sys.path.insert(0, str(ROOT / "backend"))
if "MODEL_DIR" not in os.environ and (ROOT / "models" / "wavlm-base-plus").exists():
    os.environ["MODEL_DIR"] = str(ROOT / "models")
os.environ.setdefault("DATA_DIR", tempfile.mkdtemp(prefix="pehchaan-eval-"))
os.environ["RESULTS_PATH"] = str(RESULTS)

from app import audio  # noqa: E402
from app.engine import Engine, decide, features  # noqa: E402
from app.engine import calibrate as calibrate_mod  # noqa: E402
from app.engine.decide import Thresholds  # noqa: E402

ROLES = {"sys-haan": "haan", "sys-nahi": "nahi", "sys-galat": "retract"}
SYSTEM = set(ROLES)


# ---------------------------------------------------------------- data
@dataclass
class Speaker:
    id: str
    enrol: dict[str, list[Path]]  # session 1
    test: dict[str, list[Path]]  # session 2, phrases that were taught
    extra: dict[str, list[Path]]  # session 2, words never taught

    @property
    def synthetic(self) -> bool:
        return self.id.startswith("synth-")

    @property
    def corpus(self) -> bool:
        return self.id.startswith("torgo-")


def wavs(d: Path) -> list[Path]:
    return sorted(d.glob("*.wav"), key=lambda p: (len(p.stem), p.stem))


GROUPS = ("main", "torgo")
SECTIONS = {  # results.json keys per speaker group
    "main": {"heldout": "heldout", "calibration": "calibration", "reject": "reject"},
    "torgo": {
        "heldout": "corpus_heldout",
        "calibration": "corpus_calibration",
        "reject": "corpus_reject",
    },
}


def load_group(group: str = "main", only: list[str] | None = None) -> list[Speaker]:
    """main: the team's own recorded speakers if any exist, else the SYNTHETIC stand-ins.
    torgo: real dysarthric speech from the TORGO database (reported separately, never mixed into main)."""
    every = load_speakers(only=only)
    if group == "torgo":
        return [s for s in every if s.corpus]
    own = [s for s in every if not s.corpus and not s.synthetic]
    return own or [s for s in every if s.synthetic]


def load_speakers(root: Path = PRIVATE, only: list[str] | None = None) -> list[Speaker]:
    out = []
    for d in sorted(
        p
        for p in root.glob("*")
        if (p / "session1").is_dir() and (p / "session2").is_dir()
    ):
        if only and d.name not in only:
            continue
        enrol = {
            p.name: wavs(p)
            for p in sorted((d / "session1").iterdir())
            if p.is_dir() and wavs(p)
        }
        s2 = {
            p.name: wavs(p)
            for p in sorted((d / "session2").iterdir())
            if p.is_dir() and wavs(p)
        }
        out.append(
            Speaker(
                d.name,
                enrol,
                {k: v for k, v in s2.items() if k in enrol},
                {k: v for k, v in s2.items() if k not in enrol},
            )
        )
    return out


def data_summary(speakers: list[Speaker]) -> dict[str, Any]:
    return {
        "speakers": [
            {
                "id": s.id,
                "synthetic": s.synthetic,
                "phrases": len([p for p in s.enrol if p not in SYSTEM]),
                "enrol_clips": sum(len(v) for v in s.enrol.values()),
                "test_clips": sum(len(v) for v in s.test.values()),
                "extra_words": len(s.extra),
            }
            for s in speakers
        ],
        "all_synthetic": all(s.synthetic for s in speakers),
        "note": (
            "SYNTHETIC: speakers made with a local Hindi TTS voice, slowed and muffled. These numbers test the "
            "pipeline only; they are not results on real slurred speech."
        )
        if all(s.synthetic for s in speakers)
        else "",
    }


# ---------------------------------------------------------------- features (cached across A/Bs)
_wav_cache: dict[Path, np.ndarray] = {}


_voiced_cache: dict[Path, float] = {}


def voiced(p: Path) -> float:
    """The app's "is this speech?" measure, on the decoded clip (before trimming and normalising)."""
    if p not in _voiced_cache:
        _voiced_cache[p] = audio.voiced_fraction(audio.decode_wav(p.read_bytes()))
    return _voiced_cache[p]


def load(p: Path) -> np.ndarray:
    if p not in _wav_cache:
        _wav_cache[p] = audio.prepare(audio.decode_wav(p.read_bytes()))
    return _wav_cache[p]


@dataclass
class Config:
    kind: str = "wavlm"
    mode: str = "min"
    augment: bool = True
    takes: int = 3

    def label(self) -> str:
        return f"{self.kind}/{self.mode}/{'aug' if self.augment else 'noaug'}/{self.takes}take"


def default_kind() -> str:
    return "wavlm" if features.wavlm_available() else "mfcc"


def build_engine(spk: Speaker, cfg: Config, th: Thresholds | None = None) -> Engine:
    eng = Engine(kind=cfg.kind, mode=cfg.mode, use_augment=cfg.augment)
    if th is not None:
        eng.base = th
    for pid, files in spk.enrol.items():
        for k, f in enumerate(files[: cfg.takes]):
            eng.add_sample(
                pid,
                f"{pid}#{k}",
                "enrol",
                load(f),
                role=ROLES.get(pid),
                created_at=float(k),
            )
    eng.recalibrate()
    return eng


def raw_loo_cutoff(eng: Engine) -> float | None:
    """mean + 2 std of the held-out intra distances, before clamping (None until 3 phrases x 3 takes)."""
    if not eng.cal.from_loo or len(eng.cal.intra) < 2:
        return None
    return float(np.mean(eng.cal.intra) + 2 * np.std(eng.cal.intra))


# ---------------------------------------------------------------- scoring
@dataclass
class Trial:
    speaker: str
    truth: str | None  # None for words never taught / noise
    file: str
    ranked: list[tuple[str, float]]
    ms: float
    voiced: float = 1.0  # share of voiced frames (the app's "is this speech?" gate)

    @property
    def d1(self) -> float:
        return self.ranked[0][1]

    @property
    def d2(self) -> float:
        return self.ranked[1][1] if len(self.ranked) > 1 else float("inf")


def score(
    eng: Engine,
    spk: Speaker,
    files: dict[str, list[Path]],
    truth_known: bool = True,
    min_takes: int = 2,
) -> list[Trial]:
    """Rank each clip against the taught phrases. The app needs 2 takes before it matches a phrase; the
    1-take A/B lowers that to 1 so the cost of fewer takes can be measured."""
    out = []
    ready = eng.store.ready(min_takes)
    for pid, fs in files.items():
        if pid in SYSTEM:
            continue
        for f in fs:
            t0 = time.perf_counter()
            feats = eng.feats(load(f))
            ranked = decide.rank(feats, ready, eng.mode)
            ms = 1000 * (time.perf_counter() - t0)
            out.append(
                Trial(
                    spk.id,
                    pid if truth_known else None,
                    str(f.relative_to(EVAL)),
                    ranked,
                    ms,
                    voiced(f),
                )
            )
    return out


def outcome(t: Trial, cutoff: float, margin: float) -> str:
    if t.voiced < audio.MIN_VOICED_MATCH or t.d1 > cutoff:
        return "reject"
    if t.d2 - t.d1 < margin:
        return "ambiguous"
    return "confident"


@dataclass
class ConfirmClip:
    """One of the speaker's own session-2 haan / nahi clips: its distances to haan, nahi and the nearest other
    taught phrase, and whether it is voiced."""

    role: str  # what they actually said: haan | nahi
    d_haan: float
    d_nahi: float
    d_other: float
    voiced: float = 1.0

    def heard(self, cutoff: float, margin: float) -> str:
        """The app's confirm rule (service.confirm + decide.answer): voiced, the nearer of haan / nahi, within
        the cutoff, ahead by margin / 2, and nearer than every other taught phrase."""
        if self.voiced < audio.MIN_VOICED_CONFIRM:
            return "unknown"
        best, d1, d2 = (
            ("haan", self.d_haan, self.d_nahi)
            if self.d_haan <= self.d_nahi
            else ("nahi", self.d_nahi, self.d_haan)
        )
        if d1 > cutoff or d2 - d1 < margin / 2 or self.d_other <= d1:
            return "unknown"
        return best


def confirm_clips(eng: Engine, spk: Speaker) -> list[ConfirmClip]:
    haan, nahi = eng.store.by_role("haan"), eng.store.by_role("nahi")
    if haan is None or nahi is None:
        return []
    out = []
    for role, pid in (("haan", "sys-haan"), ("nahi", "sys-nahi")):
        for f in spk.test.get(pid, []):
            feats = eng.feats(load(f))
            others = decide.rank(feats, eng.store.ready(1), eng.mode)
            out.append(
                ConfirmClip(
                    role,
                    decide.phrase_distance(feats, haan.templates(), eng.mode),
                    decide.phrase_distance(feats, nahi.templates(), eng.mode),
                    others[0][1] if others else float("inf"),
                    voiced(f),
                )
            )
    return out


class Answers:
    """Replays the speaker's own haan / nahi clips round-robin, as heard at the given thresholds.

    A speaker with no yes / no recordings (some TORGO speakers) gets a simulated confirm step that always
    hears them right; `simulated` marks it so the report can say so.
    """

    def __init__(self, clips: list[ConfirmClip], cutoff: float, margin: float) -> None:
        self.haan = [c.heard(cutoff, margin) for c in clips if c.role == "haan"]
        self.nahi = [c.heard(cutoff, margin) for c in clips if c.role == "nahi"]
        self.simulated = not self.haan or not self.nahi
        self._h = cycle(["haan"] if self.simulated else self.haan)
        self._n = cycle(["nahi"] if self.simulated else self.nahi)

    def says_haan(self) -> str:
        return str(next(self._h))

    def says_nahi(self) -> str:
        return str(next(self._n))


@dataclass
class Prepared:
    """Everything threshold-independent for one speaker and config: computed once, evaluated many times."""

    speaker: Speaker
    trials: list[Trial]
    raw_cutoff: float | None
    confirm: list[ConfirmClip]
    extra: list[Trial] = field(default_factory=list)


def prepare(spk: Speaker, cfg: Config, with_extra: bool = False) -> Prepared:
    eng = build_engine(spk, cfg)
    trials = score(eng, spk, spk.test, min_takes=min(2, cfg.takes))
    extra = score(eng, spk, spk.extra, truth_known=False) if with_extra else []
    return Prepared(spk, trials, raw_loo_cutoff(eng), confirm_clips(eng, spk), extra)


def run(prep: Prepared, base_cutoff: float, margin: float) -> tuple[list[str], float]:
    cutoff = user_cutoff(prep.raw_cutoff, base_cutoff)
    ans = Answers(prep.confirm, cutoff, margin)
    return [simulate(t, cutoff, margin, ans) for t in prep.trials], cutoff


def simulate(t: Trial, cutoff: float, margin: float, ans: Answers) -> str:
    """The Talk loop for one utterance with an honest speaker (haan only for the phrase they meant).

    Mirrors talk/machine.ts: read back candidate 1; "unknown" repeats the question once; "nahi" moves to
    candidate 2; a second miss apologises. Outcomes: correct (first question), correct_after_asking,
    asked_again (no action), rejected (refused at once), wrong_action (acted on a phrase not meant).
    """
    if outcome(t, cutoff, margin) == "reject":
        return "rejected"
    for i, (pid, _) in enumerate(t.ranked[:2]):
        right = pid == t.truth
        a = ans.says_haan() if right else ans.says_nahi()
        if a == "unknown":
            a = ans.says_haan() if right else ans.says_nahi()
        if a == "unknown":
            return "asked_again"
        if a == "haan":
            return (
                ("correct" if i == 0 else "correct_after_asking")
                if right
                else "wrong_action"
            )
    return "asked_again"


OUTCOMES = [
    "correct",
    "correct_after_asking",
    "asked_again",
    "rejected",
    "wrong_action",
]


def summarise(outs: list[str], trials: list[Trial]) -> dict[str, Any]:
    n = len(outs)
    counts = {k: outs.count(k) for k in OUTCOMES}
    top1 = sum(1 for t in trials if t.truth is not None and t.ranked[0][0] == t.truth)
    return {
        "n": n,
        "top1": round(top1 / n, 4) if n else None,
        "outcomes": counts,
        "rates": {k: round(v / n, 4) if n else None for k, v in counts.items()},
        "understood": round((counts["correct"] + counts["correct_after_asking"]) / n, 4)
        if n
        else None,
        "wrong_action_rate": round(counts["wrong_action"] / n, 4) if n else None,
    }


# ---------------------------------------------------------------- thresholds and results file
def fitted(kind: str) -> Thresholds:
    th = read_results().get("thresholds", {}).get(kind)
    if (
        th
        and isinstance(th.get("cutoff"), int | float)
        and isinstance(th.get("margin"), int | float)
    ):
        return Thresholds(cutoff=float(th["cutoff"]), margin=float(th["margin"]))
    d = decide.DEFAULTS[kind]
    return Thresholds(cutoff=d["cutoff"], margin=d["margin"])


def user_cutoff(raw: float | None, base: float) -> float:
    """What the app does: the per-user LOO cutoff, clamped to the app's CLAMP x the base."""
    lo, hi = calibrate_mod.CLAMP
    return base if raw is None else float(np.clip(raw, lo * base, hi * base))


def read_results() -> dict[str, Any]:
    try:
        data: dict[str, Any] = json.loads(RESULTS.read_text(encoding="utf-8"))
        return data
    except (OSError, ValueError):
        return {}


def update_results(section: str, value: Any, script: str) -> None:
    r = read_results()
    r[section] = value
    r.setdefault("generated_by", {})[script] = time.strftime("%Y-%m-%d %H:%M:%S")
    r["schema"] = "pehchaan-results/1"
    RESULTS.write_text(
        json.dumps(r, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )


def pct(x: float | None) -> str:
    return "–" if x is None else f"{100 * x:.0f}%"


def _cache_key(speakers: list[Speaker], cfg: Config, with_extra: bool) -> str:
    """Changes whenever the audio, the config or the engine/audio code changes."""
    h = hashlib.sha256(f"{cfg.label()}|{with_extra}".encode())
    for src in sorted((ROOT / "backend" / "app" / "engine").glob("*.py")) + [
        ROOT / "backend" / "app" / "audio.py"
    ]:
        h.update(src.read_bytes())
    for spk in speakers:
        for group in (spk.enrol, spk.test, spk.extra):
            for pid in sorted(group):
                for f in group[pid]:
                    st = f.stat()
                    h.update(f"{f}|{st.st_size}|{st.st_mtime_ns}".encode())
    return h.hexdigest()[:20]


def prepare_all(
    speakers: list[Speaker], cfg: Config, with_extra: bool = True
) -> list[Prepared]:
    """prepare() for every speaker, cached on disk in eval/private/.cache (git-ignored)."""
    cache = (
        PRIVATE
        / ".cache"
        / f"{cfg.label().replace('/', '_')}-{_cache_key(speakers, cfg, with_extra)}.pkl"
    )
    if cache.exists():
        with cache.open("rb") as fh:
            cached: list[Prepared] = pickle.load(fh)
        return cached
    preps = [prepare(s, cfg, with_extra) for s in speakers]
    cache.parent.mkdir(parents=True, exist_ok=True)
    with cache.open("wb") as fh:
        pickle.dump(preps, fh)
    return preps
