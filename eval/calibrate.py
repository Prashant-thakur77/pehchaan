"""Fit the reject cutoff and the ambiguity margin, leave-one-speaker-out, and write `thresholds`.

For every (base cutoff, margin) on a grid, the app's own rules are replayed on the held-out session-2
distances: the per-user cutoff (LOO, clamped to [0.5, 1.5] x base), the margin gate, the read-back and the
speaker's own recorded haan / nahi. A setting is allowed only if wrong actions are <= 5% and confident
read-backs of the wrong phrase are <= 5% (precision-calibrated, like a 95% target precision). Among allowed
settings the one that understands the most wins; ties go to refusing more never-taught words, then to more
first-try successes, then to the middle of the tied margins and cutoffs (away from the edges).

Each speaker is scored with thresholds fitted on the OTHER speakers. The thresholds written for the app are
fitted on all speakers. With one speaker it falls back to an odd/even split of session 2 and says so.

    python eval/calibrate.py
"""

from __future__ import annotations

import argparse
import logging
import sys
from typing import Any

import numpy as np

import common
from common import Config, Prepared

log = logging.getLogger("calibrate")

MAX_WRONG = 0.05
GRID = {
    "wavlm": (
        np.round(np.arange(0.10, 0.80, 0.01), 3),
        np.round(np.arange(0.0, 0.20, 0.004), 4),
    ),
    "mfcc": (
        np.round(np.arange(0.15, 1.20, 0.015), 3),
        np.round(np.arange(0.0, 0.30, 0.006), 4),
    ),
}


def evaluate(preps: list[Prepared], cutoff: float, margin: float) -> dict[str, float]:
    outs: list[str] = []
    confident_wrong = 0
    extra_refused, extra_n = 0, 0
    for p in preps:
        o, cu = common.run(p, cutoff, margin)
        outs += o
        confident_wrong += sum(
            1
            for t in p.trials
            if common.outcome(t, cu, margin) == "confident"
            and t.ranked[0][0] != t.truth
        )
        extra_n += len(p.extra)
        extra_refused += sum(
            1 for t in p.extra if common.outcome(t, cu, margin) == "reject"
        )
    n = len(outs) or 1
    return {
        "understood": (outs.count("correct") + outs.count("correct_after_asking")) / n,
        "first_try": outs.count("correct") / n,
        "wrong": outs.count("wrong_action") / n,
        "confident_wrong": confident_wrong / n,
        "extra_refused": extra_refused / extra_n if extra_n else 0.0,
        "n": len(outs),
    }


def fit(preps: list[Prepared], kind: str) -> dict[str, Any]:
    cutoffs, margins = GRID[kind]
    rows = []
    for c in cutoffs:
        for m in margins:
            r = evaluate(preps, float(c), float(m))
            if r["wrong"] <= MAX_WRONG and r["confident_wrong"] <= MAX_WRONG:
                rows.append(
                    (
                        round(r["understood"], 4),
                        round(r["extra_refused"], 4),
                        round(r["first_try"], 4),
                        float(m),
                        float(c),
                        r,
                    )
                )
    if not rows:
        d = common.decide.DEFAULTS[kind]
        return {"cutoff": d["cutoff"], "margin": d["margin"], "feasible": False}
    best = max(rows, key=lambda x: x[:3])
    ties = [x for x in rows if x[:3] == best[:3]]
    tie_margins = sorted({x[3] for x in ties})
    margin = tie_margins[len(tie_margins) // 2]
    tie_cutoffs = sorted(x[4] for x in ties if x[3] == margin)
    cutoff = tie_cutoffs[len(tie_cutoffs) // 2]
    r = evaluate(preps, cutoff, margin)
    return {
        "cutoff": round(cutoff, 4),
        "margin": round(margin, 4),
        "feasible": True,
        "fit": {k: round(v, 4) if isinstance(v, float) else v for k, v in r.items()},
    }


def split_half(p: Prepared, keep: int) -> Prepared:
    return Prepared(
        p.speaker, p.trials[keep::2], p.raw_cutoff, p.confirm, p.extra[keep::2]
    )


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--group", choices=common.GROUPS, default="main")
    group = ap.parse_args().group
    speakers = common.load_group(group)
    if not speakers:
        log.error("no speakers in eval/private (see eval/README.md)")
        return 1
    kinds = ["wavlm", "mfcc"] if common.features.wavlm_available() else ["mfcc"]
    thresholds: dict[str, Any] = {}
    loso: dict[str, Any] = {}
    for kind in kinds:
        preps = common.prepare_all(speakers, Config(kind=kind))
        held = []
        if len(preps) >= 2:
            method = "leave-one-speaker-out"
            for i, p in enumerate(preps):
                th = fit(preps[:i] + preps[i + 1 :], kind)
                r = evaluate([p], th["cutoff"], th["margin"])
                held.append(
                    {
                        "speaker": p.speaker.id,
                        "synthetic": p.speaker.synthetic,
                        "fitted_on_others": th,
                        **{
                            k: round(v, 4) if isinstance(v, float) else v
                            for k, v in r.items()
                        },
                    }
                )
        else:
            method = "one speaker: fitted on odd session-2 clips, scored on even ones"
            th = fit([split_half(preps[0], 1)], kind)
            r = evaluate([split_half(preps[0], 0)], th["cutoff"], th["margin"])
            held.append(
                {
                    "speaker": preps[0].speaker.id,
                    "synthetic": preps[0].speaker.synthetic,
                    "fitted_on_others": th,
                    **{
                        k: round(v, 4) if isinstance(v, float) else v
                        for k, v in r.items()
                    },
                }
            )
        final = fit(preps, kind)
        final.update(
            method=method,
            max_wrong=MAX_WRONG,
            speakers=[p.speaker.id for p in preps],
            fitted_on_synthetic=all(p.speaker.synthetic for p in preps),
        )
        thresholds[kind] = final
        loso[kind] = {"method": method, "per_speaker": held}
        log.info(
            "%s: cutoff %.3f margin %.3f (fit: %s) · held-out: %s",
            kind,
            final["cutoff"],
            final["margin"],
            final.get("fit"),
            [
                (h["speaker"], common.pct(h["understood"]), common.pct(h["wrong"]))
                for h in held
            ],
        )
    if group == "main":  # only the main group sets the thresholds the app may use
        common.update_results("thresholds", thresholds, "calibrate.py")
    else:
        for kind, th in thresholds.items():
            loso[kind]["fitted_on_all"] = th
    common.update_results(common.SECTIONS[group]["calibration"], loso, "calibrate.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
