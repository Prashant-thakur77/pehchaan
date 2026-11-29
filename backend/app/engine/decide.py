"""Turn distances into safe decisions: confident, ambiguous or reject; and haan / nahi / unknown."""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from . import dtw
from .templates import PhraseTemplates, TemplateStore

CAUTION = {"savdhan": 1.5, "santulit": 1.0, "tez": 0.6}
DEFAULTS = {
    "wavlm": {"cutoff": 0.30, "margin": 0.056},
    "mfcc": {"cutoff": 0.45, "margin": 0.08},
}


class TeachMore(Exception):
    """Fewer than 2 phrases have at least 2 samples."""


class ConfirmNotReady(Exception):
    """haan or nahi has no samples yet."""


@dataclass(frozen=True)
class Thresholds:
    cutoff: float
    margin: float


@dataclass
class MatchResult:
    outcome: str  # confident | ambiguous | reject
    ranked: list[tuple[str, float]]  # (phrase_id, distance), nearest first
    margin: float
    cutoff: float
    margin_used: float


def phrase_distance(feats: np.ndarray, mats: list[np.ndarray], mode: str = "min") -> float:
    """min over templates, or the mean of the best two (`best2`)."""
    if not mats:
        return math.inf
    ds = sorted(dtw.dist(feats, m) for m in mats)
    if mode == "best2" and len(ds) >= 2:
        return (ds[0] + ds[1]) / 2
    return ds[0]


def rank(
    feats: np.ndarray,
    phrases: list[PhraseTemplates],
    mode: str = "min",
    exclude: str | None = None,
) -> list[tuple[str, float]]:
    """Distances to each phrase, nearest first. `exclude` leaves one sample out (for self-tests)."""
    out = []
    for p in phrases:
        mats = p.templates(exclude=exclude, with_average=exclude is None or not _owns(p, exclude))
        if mats:
            out.append((p.phrase_id, phrase_distance(feats, mats, mode)))
    return sorted(out, key=lambda x: x[1])


def _owns(p: PhraseTemplates, sample_id: str) -> bool:
    return any(s.id == sample_id for s in p.samples)


def caution_factor(caution: str) -> float:
    return CAUTION.get(caution, 1.0)


def decide(ranked: list[tuple[str, float]], th: Thresholds, caution: str = "santulit") -> MatchResult:
    if len(ranked) < 2:
        raise TeachMore()
    d1, d2 = ranked[0][1], ranked[1][1]
    margin = d2 - d1
    needed = th.margin * caution_factor(caution)
    if d1 > th.cutoff:
        outcome = "reject"
    elif margin < needed:
        outcome = "ambiguous"
    else:
        outcome = "confident"
    return MatchResult(outcome, ranked, margin, th.cutoff, needed)


def match(
    feats: np.ndarray,
    store: TemplateStore,
    th: Thresholds,
    caution: str = "santulit",
    mode: str = "min",
) -> MatchResult:
    """Score the non-system phrases that have at least 2 samples; haan/nahi never take part."""
    ready = store.ready(2)
    if len(ready) < 2:
        raise TeachMore()
    return decide(rank(feats, ready, mode), th, caution)


def answer(
    feats: np.ndarray,
    store: TemplateStore,
    th: Thresholds,
    roles: tuple[str, ...] = ("haan", "nahi"),
    mode: str = "min",
) -> str:
    """Compare with the system phrases in `roles`. The nearer one wins if it is within the cutoff, ahead of
    the next by at least half the ambiguity margin, AND nearer than every other phrase the user taught.

    The last check matters: people often repeat their phrase instead of answering. A clip that is closer to
    one of their phrases than to their own haan is not a haan, so it can never trigger an action.
    """
    pool = [p for r in roles if (p := store.by_role(r)) is not None and p.real()]
    have = {p.role for p in pool}
    if "haan" in roles and "nahi" in roles and not {"haan", "nahi"} <= have:
        raise ConfirmNotReady()
    ranked = rank(feats, pool, mode)
    if len(ranked) < 2:
        raise ConfirmNotReady()
    (best, d1), (_, d2) = ranked[0], ranked[1]
    if d1 > th.cutoff or d2 - d1 < th.margin / 2:
        return "unknown"
    others = rank(feats, store.ready(1), mode)
    if others and others[0][1] <= d1:
        return "unknown"
    role = next(p.role for p in pool if p.phrase_id == best)
    return role or "unknown"


def pct(d: float, cutoff: float) -> int:
    """Display-only % match: 1 / (1 + exp((d - ref) / ref)), ref = cutoff / 2."""
    ref = max(cutoff / 2, 1e-6)
    z = (d - ref) / ref
    if z > 50:
        return 0
    return int(round(100 / (1 + math.exp(z))))
