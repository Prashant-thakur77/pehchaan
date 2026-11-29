"""Refuse rather than guess: silence, noise and words that were never taught, through the app's own path.

For each speaker's engine (taught from session 1, thresholds fitted on the other speakers):
  * 50 near-silence clips, 50 noise clips (white + pink, several levels), and every never-taught word clip
    available -> refused (rejected outright) vs. read back as a question (the user would then say nahi).
  * false "haan": the same clips plus the other phrases' clips sent to the confirm step. Only the user's own
    haan should ever count as yes, so every haan here is a potential wrong action.

    python eval/reject_tests.py
"""

from __future__ import annotations

import argparse
import logging
import sys
from typing import Any

import numpy as np

import common
from common import Config

log = logging.getLogger("reject")

N_SILENCE = 50
N_NOISE = 50
SR = 16000


def silence_clips(seed: int = 1) -> list[np.ndarray]:
    rng = np.random.default_rng(seed)
    return [
        (
            rng.normal(0, rng.uniform(1e-4, 1.5e-3), int(SR * rng.uniform(0.5, 2.5)))
        ).astype(np.float32)
        for _ in range(N_SILENCE)
    ]


def noise_clips(seed: int = 2) -> list[np.ndarray]:
    rng = np.random.default_rng(seed)
    out = []
    for k in range(N_NOISE):
        n = int(SR * rng.uniform(0.6, 3.0))
        x = rng.normal(0, 1, n)
        if k % 2:  # pink: 1/f by filtering white noise in the frequency domain
            spec = np.fft.rfft(x)
            f = np.arange(len(spec))
            spec[1:] /= np.sqrt(f[1:])
            x = np.fft.irfft(spec, n)
        x = x / (np.std(x) + 1e-9) * rng.uniform(0.005, 0.15)
        out.append(x.astype(np.float32))
    return out


def app_outcome(
    eng: Any, raw: np.ndarray, cutoff: float, margin: float, min_takes: int = 2
) -> str:
    """What /api/match would answer: too-short speech is refused before matching."""
    if (
        common.audio.speech_seconds(raw) < common.audio.MIN_SPEECH_S
        or common.audio.voiced_fraction(raw) < common.audio.MIN_VOICED_MATCH
    ):
        return "reject"
    feats = eng.feats(common.audio.prepare(raw))
    ranked = common.decide.rank(feats, eng.store.ready(min_takes), eng.mode)
    t = common.Trial("", None, "", ranked, 0.0)
    return common.outcome(t, cutoff, margin)


def heard_as(eng: Any, raw: np.ndarray) -> str:
    if (
        common.audio.speech_seconds(raw) < 0.15
        or common.audio.voiced_fraction(raw) < common.audio.MIN_VOICED_CONFIRM
    ):
        return "unknown"  # what /api/confirm answers for silence, hiss or noise
    return str(eng.confirm_wav(common.audio.prepare(raw)))


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--group", choices=common.GROUPS, default="main")
    group = ap.parse_args().group
    speakers = common.load_group(group)
    if not speakers:
        log.error("no speakers in eval/private (see eval/README.md)")
        return 1
    kind = common.default_kind()
    cfg = Config(kind=kind)
    base = common.fitted(kind)
    from heldout import held_out_thresholds

    loso = held_out_thresholds(kind, common.SECTIONS[group]["calibration"])
    groups: dict[str, dict[str, int]] = {}
    false_haan: dict[str, dict[str, int]] = {}

    def add(table: dict[str, dict[str, int]], group: str, key: str) -> None:
        g = table.setdefault(group, {"n": 0})
        g["n"] += 1
        g[key] = g.get(key, 0) + 1

    sil, noi = silence_clips(), noise_clips()
    for spk in speakers:
        th = loso.get(spk.id, base)
        eng = common.build_engine(spk, cfg, th)
        cutoff = common.user_cutoff(common.raw_loo_cutoff(eng), th.cutoff)
        eng.cal.cutoff_user = cutoff  # confirm uses the same per-user cutoff as the app
        eng.base = th
        sets = {
            "silence": sil,
            "noise": noi,
            "non_enrolled": [
                common.audio.decode_wav(f.read_bytes())
                for fs in spk.extra.values()
                for f in fs
            ],
        }
        for kind_of_clip, clips in sets.items():
            for raw in clips:
                o = app_outcome(eng, raw, cutoff, th.margin)
                add(groups, kind_of_clip, "refused" if o == "reject" else "asked")
                add(
                    false_haan,
                    kind_of_clip,
                    "haan" if heard_as(eng, raw) == "haan" else "not_haan",
                )
        for pid, fs in spk.test.items():
            if pid in common.SYSTEM:
                continue
            for f in fs:
                add(
                    false_haan,
                    "other_phrases",
                    "haan"
                    if heard_as(eng, common.audio.decode_wav(f.read_bytes())) == "haan"
                    else "not_haan",
                )
        for f in spk.test.get("sys-nahi", []):
            add(
                false_haan,
                "own_nahi",
                "haan"
                if heard_as(eng, common.audio.decode_wav(f.read_bytes())) == "haan"
                else "not_haan",
            )

    def rate(g: dict[str, int], key: str) -> float | None:
        return round(g.get(key, 0) / g["n"], 4) if g.get("n") else None

    out = {
        "data": common.data_summary(speakers),
        "groups": {
            k: {**v, "refused_rate": rate(v, "refused")} for k, v in groups.items()
        },
        "false_haan": {
            k: {**v, "haan_rate": rate(v, "haan")} for k, v in false_haan.items()
        },
        "target": "silence and noise refused >= 95% (PLAN §8.6); never-taught words reported as they are",
    }
    sn = {k: groups[k] for k in ("silence", "noise") if k in groups}
    tot = sum(v["n"] for v in sn.values())
    out["silence_noise_refused"] = (
        round(sum(v.get("refused", 0) for v in sn.values()) / tot, 4) if tot else None
    )
    for k, v in out["groups"].items():
        log.info("%-13s n=%3d refused %s", k, v["n"], common.pct(v["refused_rate"]))
    for k, v in out["false_haan"].items():
        log.info(
            "false haan · %-13s n=%3d heard as haan %s",
            k,
            v["n"],
            common.pct(v["haan_rate"]),
        )
    common.update_results(common.SECTIONS[group]["reject"], out, "reject_tests.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
