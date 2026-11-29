"""FAR / FRR as the reject cutoff moves (a DET-style curve), from the held-out distances.

target trials: a session-2 clip's distance to the phrase it really is (FRR: refused although taught).
impostor trials: a never-taught word's distance to its nearest phrase (FAR: let through although never taught).

    python eval/det.py
"""

from __future__ import annotations

import logging
import sys

import numpy as np

import common
from common import Config

log = logging.getLogger("det")


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    speakers = common.load_group("main")
    if not speakers:
        log.error("no speakers in eval/private (see eval/README.md)")
        return 1
    kind = common.default_kind()
    preps = common.prepare_all(speakers, Config(kind=kind))
    target = np.array(
        [
            next(d for pid, d in t.ranked if pid == t.truth)
            for p in preps
            for t in p.trials
        ]
    )
    impostor = np.array([t.d1 for p in preps for t in p.extra])
    if not len(target) or not len(impostor):
        log.error("need both taught and never-taught clips")
        return 1
    grid = np.unique(
        np.round(
            np.quantile(np.concatenate([target, impostor]), np.linspace(0, 1, 41)), 4
        )
    )
    points = [
        {
            "cutoff": float(c),
            "far": round(float(np.mean(impostor <= c)), 4),
            "frr": round(float(np.mean(target > c)), 4),
        }
        for c in grid
    ]
    eer = min(points, key=lambda p: abs(p["far"] - p["frr"]))
    out = {
        "features": kind,
        "n_target": int(len(target)),
        "n_impostor": int(len(impostor)),
        "points": points,
        "eer": {
            "cutoff": eer["cutoff"],
            "rate": round((eer["far"] + eer["frr"]) / 2, 4),
        },
        "data": common.data_summary(speakers),
    }
    log.info(
        "DET %s: %d target, %d impostor, EER ~%s at cutoff %.3f",
        kind,
        len(target),
        len(impostor),
        common.pct(out["eer"]["rate"]),
        eer["cutoff"],
    )
    common.update_results("det", out, "det.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
