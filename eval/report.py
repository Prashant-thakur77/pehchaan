"""Turn eval/results.json into the README table and the deck numbers. Every number is read from the file.

    python eval/report.py            # writes summary + negative_result into results.json, prints the tables
    python eval/report.py --check    # no writes: required keys exist, and README / deck tables are current

The README and submission/deck.md carry the table between <!-- results:start --> and <!-- results:end -->;
--check fails if what is there differs from what this script renders now.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

EVAL = Path(__file__).resolve().parent
ROOT = EVAL.parent
RESULTS = EVAL / "results.json"
DOCS = [ROOT / "README.md", ROOT / "submission" / "deck.md"]
START, END = "<!-- results:start -->", "<!-- results:end -->"
REQUIRED = [
    "heldout",
    "thresholds",
    "calibration",
    "reject",
    "det",
    "sweep",
    "real_user",
    "summary",
    "negative_result",
    "experiments",
]


def pct(x: float | None) -> str:
    return "–" if x is None else f"{100 * x:.0f}%"


def get(d: dict[str, Any], path: str) -> Any:
    for k in path.split("."):
        if not isinstance(d, dict) or k not in d:
            return None
        d = d[k]
    return d


def derive(r: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    h = r.get("heldout", {})
    main = get(h, "main.pooled") or {}
    data = h.get("data", {})
    rej = r.get("reject", {})
    fh = rej.get("false_haan", {})
    fh_n = sum(v.get("n", 0) for v in fh.values())
    fh_haan = sum(v.get("haan", 0) for v in fh.values())
    summary = {
        "synthetic": bool(data.get("all_synthetic")),
        "speakers": len(data.get("speakers", [])),
        "n_test": main.get("n"),
        "understood": main.get("understood"),
        "first_try": get(main, "rates.correct"),
        "after_asking": get(main, "rates.correct_after_asking"),
        "asked_again": get(main, "rates.asked_again"),
        "rejected": get(main, "rates.rejected"),
        "wrong_action_rate": main.get("wrong_action_rate"),
        "top1": main.get("top1"),
        "median_ms": main.get("median_ms"),
        "baseline_correct": get(h, "baseline.pooled.correct"),
        "silence_noise_refused": rej.get("silence_noise_refused"),
        "non_enrolled_refused": get(rej, "groups.non_enrolled.refused_rate"),
        "false_haan": {"n": fh_n, "haan": fh_haan},
        "features": (h.get("main") or {}).get("config", "").split("/")[0] or None,
    }
    ab = [
        x
        for x in h.get("ab", [])
        if x.get("name") != "main" and x.get("understood") is not None
    ]
    neg: dict[str, Any] = {"text": None}
    if ab and main.get("understood") is not None:
        worst = min(ab, key=lambda x: x["understood"] - main["understood"])
        drop = main["understood"] - worst["understood"]
        if drop > 0:
            neg = {
                "name": worst["name"],
                "change": worst["change"],
                "from": main["understood"],
                "to": worst["understood"],
                "n": worst["n"],
                "text": f"{worst['change']}: understood falls from {pct(main['understood'])} to "
                f"{pct(worst['understood'])} (n={worst['n']}).",
            }
    mf = get(r, "calibration.mfcc.per_speaker") or []
    bad = [x for x in mf if x.get("understood") == 0]
    if bad:
        neg["also"] = (
            f"The light MFCC option does not carry its thresholds across voices: fitted on the other "
            f"speaker, it understood 0% for {', '.join(x['speaker'] for x in bad)}."
        )
    return summary, neg


def table(r: dict[str, Any]) -> str:
    s = r.get("summary", {})
    h = r.get("heldout", {})
    lines = []
    if s.get("synthetic"):
        lines.append(
            "> **SYNTHETIC stand-in data.** These numbers come from speakers made with a local Hindi "
            "text-to-speech voice (slowed, muffled, made irregular). They test the pipeline only and are "
            "not results on real slurred speech. Real recordings replace them."
        )
        lines.append("")
    lines += [
        "| Held-out test (session 2, never used for teaching) | Pehchaan |",
        "|---|---|",
        f"| Clips | {s.get('n_test')} from {s.get('speakers')} speaker(s) |",
        f"| Right phrase ranked first | {pct(s.get('top1'))} |",
        f"| Understood (acted after the speaker's own haan) | {pct(s.get('understood'))} |",
        f"| … on the first question | {pct(s.get('first_try'))} |",
        f"| … after asking about a second guess | {pct(s.get('after_asking'))} |",
        f"| Asked to repeat (no action) | {pct(s.get('asked_again'))} |",
        f"| Refused at once | {pct(s.get('rejected'))} |",
        f"| **Wrong actions** | **{pct(s.get('wrong_action_rate'))}** |",
        f"| Normal voice assistant (whisper-small, Hindi), same clips | "
        f"{pct(s.get('baseline_correct')) if s.get('baseline_correct') is not None else 'not run yet'} |",
        f"| Silence and noise refused | {pct(s.get('silence_noise_refused'))} |",
        f"| Never-taught words refused | {pct(s.get('non_enrolled_refused'))} |",
        f"| Not-haan clips heard as haan | {get(s, 'false_haan.haan')} of {get(s, 'false_haan.n')} |",
        f"| Median time per match (features + DTW) | {s.get('median_ms')} ms ({s.get('features')}) |",
    ]
    lat = r.get("latency")
    if lat:
        lines.append(
            f"| /api/match round trip on a laptop CPU, {lat['n']} requests | p50 {lat['round_trip_ms']['p50']:.0f} ms, "
            f"p95 {lat['round_trip_ms']['p95']:.0f} ms (target ≤ {lat['targets']['total_ms']} ms) |"
        )
    ab = h.get("ab", [])
    if ab:
        lines += [
            "",
            "| One change at a time | Ranked first | Understood | Wrong actions |",
            "|---|---|---|---|",
        ]
        lines += [
            f"| {x['change']} | {pct(x.get('top1'))} | {pct(x.get('understood'))} | {pct(x.get('wrong_action_rate'))} |"
            for x in ab
        ]
    neg = r.get("negative_result", {})
    if neg.get("text"):
        lines += [
            "",
            f"**Negative result:** {neg['text']}"
            + (f" {neg['also']}" if neg.get("also") else ""),
        ]
    lines += corpus_table(r)
    ru = r.get("real_user", {})
    lines += [
        "",
        "**Real-user test:** "
        + (
            ru.get("summary")
            if ru.get("found")
            else (ru.get("note") or "not yet done.")
        ),
    ]
    return "\n".join(lines)


def corpus_table(r: dict[str, Any]) -> list[str]:
    """Real dysarthric speech (TORGO), reported on its own, never mixed into the main numbers."""
    h = r.get("corpus_heldout")
    if not h:
        return []
    main = get(h, "main.pooled") or {}
    per = get(h, "main.per_speaker") or []
    rej = r.get("corpus_reject", {})
    base = get(h, "baseline.pooled.correct")
    sim = main.get("confirm_simulated_for") or []
    lines = [
        "",
        f"**Real dysarthric speech** ({len(per)} people with cerebral palsy or ALS from the TORGO database; English "
        "single words, so not the app's Hindi phrases; taught from 2–3 of their own recordings per word, tested on "
        "later ones; each person scored with thresholds fitted on the others"
        + ("" if sim else "; the confirm step uses their own recorded yes / no")
        + ")",
        "",
        "| Held-out (TORGO) | Pehchaan |",
        "|---|---|",
        f"| Clips | {main.get('n')} |",
        f"| Right word ranked first | {pct(main.get('top1'))} |",
        f"| Understood (acted after their own yes) | {pct(main.get('understood'))} |",
        f"| **Wrong actions** | **{pct(main.get('wrong_action_rate'))}** |",
        f"| Normal voice assistant (whisper-small, English), same clips | {pct(base) if base is not None else 'not run yet'} |",
        f"| Never-taught words refused | {pct(get(rej, 'groups.non_enrolled.refused_rate'))} |",
        f"| Silence and noise refused | {pct(rej.get('silence_noise_refused'))} |",
        "| Per person, understood | "
        + ", ".join(
            f"{x['speaker'].replace('torgo-', '').upper()} {pct(x.get('understood'))}"
            for x in per
        )
        + " |",
    ]
    worst = min(per, key=lambda x: x.get("understood") or 0) if per else None
    if worst and (worst.get("understood") or 0) < (main.get("understood") or 0):
        lines += [
            "",
            f"**Negative result (TORGO):** for {worst['speaker'].replace('torgo-', '').upper()}, "
            f"Pehchaan understood {pct(worst.get('understood'))} of {worst.get('n')} held-out clips; the "
            "thresholds fitted on the other people did not fit this voice.",
        ]
    return lines


def check(r: dict[str, Any]) -> list[str]:
    problems = [f"missing key: {k}" for k in REQUIRED if k not in r]
    if not problems:
        summary, neg = derive(r)
        if summary != r["summary"]:
            problems.append("summary is stale: run python eval/report.py")
        if neg != r["negative_result"]:
            problems.append("negative_result is stale: run python eval/report.py")
        rendered = table(r)
        for doc in DOCS:
            if not doc.exists():
                continue
            text = doc.read_text(encoding="utf-8")
            if START in text and END in text:
                block = text.split(START, 1)[1].split(END, 1)[0].strip()
                if block != rendered.strip():
                    problems.append(
                        f"{doc.relative_to(ROOT)}: results table differs from results.json (run report.py --write-docs)"
                    )
            else:
                problems.append(f"{doc.relative_to(ROOT)}: no results block")
    return problems


def write_docs(rendered: str) -> None:
    for doc in DOCS:
        if doc.exists():
            text = doc.read_text(encoding="utf-8")
            if START in text and END in text:
                head, rest = text.split(START, 1)
                tail = rest.split(END, 1)[1]
                doc.write_text(
                    f"{head}{START}\n{rendered}\n{END}{tail}", encoding="utf-8"
                )


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument(
        "--write-docs",
        action="store_true",
        help="copy the table into README.md and submission/deck.md",
    )
    a = ap.parse_args()
    r: dict[str, Any] = (
        json.loads(RESULTS.read_text(encoding="utf-8")) if RESULTS.exists() else {}
    )
    if a.check:
        problems = check(r)
        for p in problems:
            print(f"FAIL {p}")
        if not problems:
            print(
                "results.json OK: every required key present, summary current, README/deck tables match"
            )
        return 1 if problems else 0
    r.setdefault("experiments", [])
    r["summary"], r["negative_result"] = derive(r)
    RESULTS.write_text(
        json.dumps(r, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    rendered = table(r)
    if a.write_docs:
        write_docs(rendered)
    print(rendered)
    return 0


if __name__ == "__main__":
    sys.exit(main())
