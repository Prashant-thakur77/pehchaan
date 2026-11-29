"""Append one recognition experiment to results.json `experiments`, with before/after numbers read from two
results files (the run before the change and the run with it). Nothing is typed by hand except the words.

    python eval/log_experiment.py --name E1 --change "..." --before before.json --after after.json --kept no --why "..."
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any

import common


def numbers(r: dict[str, Any]) -> dict[str, Any]:
    main = r.get("heldout", {}).get("main", {}).get("pooled", {})
    rej = r.get("reject", {})
    th = r.get("thresholds", {}).get(common.default_kind(), {})
    return {
        "understood": main.get("understood"),
        "wrong_action_rate": main.get("wrong_action_rate"),
        "top1": main.get("top1"),
        "non_enrolled_refused": rej.get("groups", {})
        .get("non_enrolled", {})
        .get("refused_rate"),
        "silence_noise_refused": rej.get("silence_noise_refused"),
        "per_speaker_understood": {
            s["speaker"]: s.get("understood")
            for s in r.get("heldout", {}).get("main", {}).get("per_speaker", [])
        },
        "ab_understood": {
            a["name"]: a.get("understood") for a in r.get("heldout", {}).get("ab", [])
        },
        "thresholds": {k: th.get(k) for k in ("cutoff", "margin")},
        "torgo": {
            "understood": (r.get("corpus_heldout", {}).get("main", {}).get("pooled", {}) or {}).get("understood"),
            "wrong_action_rate": (r.get("corpus_heldout", {}).get("main", {}).get("pooled", {}) or {}).get(
                "wrong_action_rate"
            ),
            "noise_refused": r.get("corpus_reject", {}).get("groups", {}).get("noise", {}).get("refused_rate"),
            "false_haan": {
                k: v.get("haan", 0) for k, v in r.get("corpus_reject", {}).get("false_haan", {}).items()
            },
        },
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    for a in ("--name", "--change", "--before", "--after", "--why"):
        ap.add_argument(a, required=True)
    ap.add_argument("--kept", choices=["yes", "no"], required=True)
    a = ap.parse_args()
    before = json.loads(Path(a.before).read_text(encoding="utf-8"))
    after = json.loads(Path(a.after).read_text(encoding="utf-8"))
    r = common.read_results()
    exps = [e for e in r.get("experiments", []) if e.get("name") != a.name]
    exps.append(
        {
            "name": a.name,
            "change": a.change,
            "kept": a.kept == "yes",
            "why": a.why,
            "synthetic_data": bool(
                after.get("heldout", {}).get("data", {}).get("all_synthetic")
            ),
            "before": numbers(before),
            "after": numbers(after),
            "at": time.strftime("%Y-%m-%d %H:%M"),
        }
    )
    common.update_results("experiments", exps, "log_experiment.py")
    print(f"logged {a.name}: kept={a.kept}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
