"""How the outcomes move with the margin (at the fitted cutoff) and with the cutoff (at the fitted margin).

python eval/sweep.py
"""

from __future__ import annotations

import logging
import sys

import numpy as np

import common
from calibrate import evaluate
from common import Config

log = logging.getLogger("sweep")


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    speakers = common.load_group("main")
    if not speakers:
        log.error("no speakers in eval/private (see eval/README.md)")
        return 1
    kind = common.default_kind()
    th = common.fitted(kind)
    preps = common.prepare_all(speakers, Config(kind=kind))

    def row(c: float, m: float) -> dict[str, float]:
        r = evaluate(preps, c, m)
        conf = sum(
            1
            for p in preps
            for t in p.trials
            if common.outcome(t, common.user_cutoff(p.raw_cutoff, c), m) == "confident"
        )
        n = sum(len(p.trials) for p in preps) or 1
        return {
            "cutoff": round(c, 4),
            "margin": round(m, 4),
            "understood": round(r["understood"], 4),
            "confident_share": round(conf / n, 4),
            "wrong": round(r["wrong"], 4),
            "extra_refused": round(r["extra_refused"], 4),
        }

    margins = np.round(np.linspace(0, 3 * th.margin if th.margin else 0.2, 16), 4)
    cutoffs = np.round(np.linspace(0.4 * th.cutoff, 1.8 * th.cutoff, 16), 4)
    out = {
        "features": kind,
        "fitted": {"cutoff": th.cutoff, "margin": th.margin},
        "by_margin": [row(th.cutoff, float(m)) for m in margins],
        "by_cutoff": [row(float(c), th.margin) for c in cutoffs],
    }
    log.info(
        "sweep %s: %d margin points, %d cutoff points", kind, len(margins), len(cutoffs)
    )
    common.update_results("sweep", out, "sweep.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
