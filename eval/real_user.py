"""The real-user section of results.json, from the tally sheet of the session (or the honest note).

Tally file (git-ignored, with the recordings): eval/private/participant_a/tally.json
  {"label": "Participant A", "condition": "as told by the caregiver", "phrases_enrolled": 6,
   "attempts": [{"intended": "paani", "outcome": "first_try|second_guess|rejected|wrong_action|asked_again",
                 "seconds": 7.5, "notes": ""}, ...],
   "quotes": ["...", "..."]}

    python eval/real_user.py
"""

from __future__ import annotations

import json
import statistics
import sys
from pathlib import Path
from typing import Any

import common

TALLY = common.PRIVATE / "participant_a" / "tally.json"
NOT_FOUND = (
    "Not done yet. So far Pehchaan has been tested on synthetic stand-in speech and on recordings of people with "
    "dysarthria from the TORGO database, not live with a user; a real-user pilot is planned "
    "(eval/real_user_checklist.md)."
)


def from_tally(path: Path) -> dict[str, Any]:
    t = json.loads(path.read_text(encoding="utf-8"))
    att = t["attempts"]
    n = len(att)
    count = lambda k: sum(1 for a in att if a["outcome"] == k)  # noqa: E731
    secs = [
        a["seconds"]
        for a in att
        if a.get("seconds") is not None
        and a["outcome"] in ("first_try", "second_guess")
    ]
    out = {
        "found": True,
        "label": t.get("label", "Participant A"),
        "condition": t.get("condition", ""),
        "phrases_enrolled": t.get("phrases_enrolled"),
        "attempts": n,
        "first_try": count("first_try"),
        "second_guess": count("second_guess"),
        "rejected": count("rejected"),
        "asked_again": count("asked_again"),
        "wrong_actions": count("wrong_action"),
        "median_seconds_to_understood": round(statistics.median(secs), 1)
        if secs
        else None,
        "quotes": t.get("quotes", [])[:3],
    }
    out["summary"] = (
        f"{out['label']}: {n} attempts, {out['first_try']} understood on the first try, "
        f"{out['second_guess']} after a second guess, {out['rejected']} refused, "
        f"{out['wrong_actions']} wrong actions; median {out['median_seconds_to_understood']} s to understood."
    )
    return out


def main() -> int:
    section = (
        from_tally(TALLY) if TALLY.exists() else {"found": False, "note": NOT_FOUND}
    )
    common.update_results("real_user", section, "real_user.py")
    print(section.get("summary") or section["note"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
