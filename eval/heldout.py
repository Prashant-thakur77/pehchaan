"""Held-out evaluation: teach from session 1, test every session-2 clip through the app's own Engine.

Per speaker: top-1 accuracy and the full outcome split of the voice flow (with the speaker's own recorded
haan / nahi answering each read-back). Then A/Bs that change one thing each (features, phrase score,
augmentation, takes 1/2/3), and the normal-assistant baseline (whisper-small, Hindi) when available.

    python eval/heldout.py                 # everything except the baseline
    python eval/heldout.py --baseline      # also the normal assistant (needs COMPARE_ASR image or model)
"""

from __future__ import annotations

import argparse
import logging
import re
import statistics
import sys
from dataclasses import replace
from typing import Any

import common
from common import Config, Speaker, Thresholds
from keywords import correct as keyword_correct

log = logging.getLogger("heldout")


def held_out_thresholds(
    kind: str, section: str = "calibration"
) -> dict[str, Thresholds]:
    """Per speaker: the thresholds calibrate.py fitted on the OTHER speakers (so no speaker is scored in-sample)."""
    cal = common.read_results().get(section, {}).get(kind, {})
    return {
        h["speaker"]: Thresholds(
            cutoff=h["fitted_on_others"]["cutoff"],
            margin=h["fitted_on_others"]["margin"],
        )
        for h in cal.get("per_speaker", [])
        if h.get("fitted_on_others", {}).get("feasible")
    }


def run_config(
    speakers: list[Speaker], cfg: Config, th: Thresholds, section: str = "calibration"
) -> dict[str, Any]:
    per, all_outs, all_trials, ms = [], [], [], []
    loso = held_out_thresholds(cfg.kind, section)
    for prep in common.prepare_all(speakers, cfg):
        t = loso.get(prep.speaker.id, th)
        outs, cutoff = common.run(prep, t.cutoff, t.margin)
        ans = common.Answers(prep.confirm, cutoff, t.margin)
        spk = prep.speaker
        per.append(
            {
                "speaker": spk.id,
                "synthetic": spk.synthetic,
                "cutoff_user": round(cutoff, 4),
                "thresholds": {
                    "cutoff_base": t.cutoff,
                    "margin": t.margin,
                    "fitted_on": "other speakers" if spk.id in loso else "all speakers",
                },
                "loo_cutoff_raw": round(prep.raw_cutoff, 4)
                if prep.raw_cutoff is not None
                else None,
                "confirm": {
                    "simulated": ans.simulated,
                    "haan_heard_as_haan": _share(ans.haan, "haan"),
                    "nahi_heard_as_haan": _share(ans.nahi, "haan"),
                    "n_haan": len(ans.haan),
                    "n_nahi": len(ans.nahi),
                },
                **common.summarise(outs, prep.trials),
            }
        )
        all_outs += outs
        all_trials += prep.trials
        ms += [t.ms for t in prep.trials]
    pooled = common.summarise(all_outs, all_trials)
    pooled["median_ms"] = round(statistics.median(ms)) if ms else None
    pooled["confirm_simulated_for"] = [
        x["speaker"] for x in per if x["confirm"]["simulated"]
    ]
    return {"config": cfg.label(), "per_speaker": per, "pooled": pooled}


def _share(answers: list[str], value: str) -> float | None:
    return round(answers.count(value) / len(answers), 4) if answers else None


def baseline(speakers: list[Speaker]) -> dict[str, Any] | None:
    from app.engine import asr_compare

    if not (
        common.os.environ.get("COMPARE_ASR") == "1" or asr_compare.settings.compare_asr
    ):
        asr_compare.settings.compare_asr = True
    if not asr_compare.enabled():
        log.info("baseline skipped: whisper-small is not in MODEL_DIR")
        return None
    per, rows = [], []
    for spk in speakers:
        hits, n = 0, 0
        for pid, files in spk.test.items():
            if pid in common.SYSTEM:
                continue
            for f in files:
                if spk.corpus:  # TORGO is English single words: the word itself must be in the transcript
                    text = asr_compare.transcribe(common.load(f), language="en")
                    ok = pid in re.findall(r"[a-z']+", (text or "").lower())
                else:
                    text = asr_compare.transcribe(common.load(f))
                    ok = keyword_correct(text, pid)
                hits += ok
                n += 1
                rows.append(
                    {
                        "speaker": spk.id,
                        "phrase": pid,
                        "file": str(f.relative_to(common.EVAL)),
                        "heard": text,
                        "correct": ok,
                    }
                )
        per.append(
            {
                "speaker": spk.id,
                "synthetic": spk.synthetic,
                "n": n,
                "correct": round(hits / n, 4) if n else None,
            }
        )
    n_all = len(rows)
    corpus = all(s.corpus for s in speakers)
    return {
        "model": f"openai/whisper-small (language={'en' if corpus else 'hi'})",
        "rule": "correct if the transcript contains the word"
        if corpus
        else "correct if the transcript contains a "
        "keyword of the intended phrase (eval/keywords.json)",
        "per_speaker": per,
        "pooled": {
            "n": n_all,
            "correct": round(sum(r["correct"] for r in rows) / n_all, 4)
            if n_all
            else None,
        },
        "examples": rows[:12],
    }


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--speakers", nargs="*")
    ap.add_argument(
        "--baseline",
        action="store_true",
        help="also run whisper-small on the same clips",
    )
    ap.add_argument("--no-ab", action="store_true")
    ap.add_argument(
        "--group",
        choices=common.GROUPS,
        default="main",
        help="main: own (or synthetic) speakers; torgo: real dysarthric speech, reported separately",
    )
    a = ap.parse_args()
    sec = common.SECTIONS[a.group]

    speakers = common.load_group(a.group, a.speakers)
    if not speakers:
        log.error(
            "no speakers in eval/private/<speaker>/session1|session2 (see eval/README.md)"
        )
        return 1
    kind = common.default_kind()
    main_cfg = Config(kind=kind)
    th = common.fitted(kind)
    log.info(
        "speakers: %s · config %s · cutoff %.3f margin %.3f",
        [s.id for s in speakers],
        main_cfg.label(),
        th.cutoff,
        th.margin,
    )
    main_run = run_config(speakers, main_cfg, th, sec["calibration"])
    p = main_run["pooled"]
    log.info(
        "MAIN: n=%d top1=%s understood=%s wrong=%s",
        p["n"],
        common.pct(p["top1"]),
        common.pct(p["understood"]),
        common.pct(p["wrong_action_rate"]),
    )

    out: dict[str, Any] = {
        "data": common.data_summary(speakers),
        "thresholds_used": {
            "cutoff_base": th.cutoff,
            "margin": th.margin,
            "per_speaker": "fitted on the other speakers (eval/calibrate.py), when available",
            "source": "eval/results.json thresholds"
            if common.read_results().get("thresholds", {}).get(kind)
            else "built-in defaults",
        },
        "main": main_run,
    }
    if not a.no_ab:
        other = (
            "mfcc"
            if kind == "wavlm"
            else ("wavlm" if common.features.wavlm_available() else None)
        )
        variants = [
            (
                "best2",
                "phrase score: mean of best 2 instead of min",
                replace(main_cfg, mode="best2"),
            ),
            (
                "no_augment",
                "no synthetic speed/noise templates",
                replace(main_cfg, augment=False),
            ),
            ("takes_2", "2 takes per phrase instead of 3", replace(main_cfg, takes=2)),
            ("takes_1", "1 take per phrase instead of 3", replace(main_cfg, takes=1)),
        ]
        if other:
            variants.insert(
                0,
                (
                    other,
                    f"features: {other} instead of {kind}",
                    replace(main_cfg, kind=other),
                ),
            )
        ab = [
            {
                "name": "main",
                "change": "none (the app's default)",
                "config": main_cfg.label(),
                **_brief(p),
            }
        ]
        for name, change, cfg in variants:
            r = run_config(speakers, cfg, common.fitted(cfg.kind), sec["calibration"])[
                "pooled"
            ]
            log.info(
                "A/B %-10s top1=%s understood=%s wrong=%s",
                name,
                common.pct(r["top1"]),
                common.pct(r["understood"]),
                common.pct(r["wrong_action_rate"]),
            )
            ab.append(
                {"name": name, "change": change, "config": cfg.label(), **_brief(r)}
            )
        out["ab"] = ab
        out["takes_curve"] = [
            {"takes": k, **next(_brief_take(x) for x in ab if x["name"] == n)}
            for k, n in ((1, "takes_1"), (2, "takes_2"), (3, "main"))
        ]
    prev = common.read_results().get(sec["heldout"], {})
    if a.no_ab and _same_data(
        prev, out
    ):  # keep the A/Bs of the last full run on the same data
        for k in ("ab", "takes_curve"):
            if k in prev:
                out[k] = prev[k]
    if a.baseline:
        b = baseline(speakers)
        if b:
            out["baseline"] = b
            log.info(
                "BASELINE whisper-small: %s correct", common.pct(b["pooled"]["correct"])
            )
    elif "baseline" in prev and _same_data(prev, out):
        out["baseline"] = prev["baseline"]
    common.update_results(sec["heldout"], out, "heldout.py")
    return 0


def _brief(r: dict[str, Any]) -> dict[str, Any]:
    return {k: r[k] for k in ("n", "top1", "understood", "wrong_action_rate", "rates")}


def _brief_take(x: dict[str, Any]) -> dict[str, Any]:
    return {k: x[k] for k in ("top1", "understood", "wrong_action_rate")}


def _same_data(prev: dict[str, Any], now: dict[str, Any]) -> bool:
    return prev.get("data", {}).get("speakers") == now["data"]["speakers"]


if __name__ == "__main__":
    sys.exit(main())
