"""Per-user calibration by leave-one-out: the reject cutoff, self-recognition % and nearest confusions."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

import numpy as np

from .decide import rank
from .templates import TemplateStore

MIN_PHRASES = 3
MIN_TAKES = 3
CLAMP = (0.5, 1.5)  # the per-user cutoff stays within these multiples of the base cutoff


@dataclass
class Calibration:
    cutoff_user: float
    from_loo: bool
    self_recognition: dict[str, int] = field(default_factory=dict)
    confusions: dict[str, list[tuple[str, float]]] = field(default_factory=dict)
    intra: list[float] = field(default_factory=list)


def fallback(default_cutoff: float) -> Calibration:
    return Calibration(cutoff_user=default_cutoff, from_loo=False)


def loo(store: TemplateStore, default_cutoff: float, mode: str = "min") -> Calibration:
    """Hold out each real sample, find its nearest phrase among everything else.

    Normal phrases compete with each other; haan and nahi compete with each other (as in confirm).
    cutoff_user = mean + 2 std of the held-out distances to their own phrase, clamped to
    [0.5, 1.5] x default, and only once 3 phrases have 3 samples (the default is used until then).
    """
    normal = [p for p in store.phrases.values() if not p.is_system and len(p.real()) >= 2]
    confirm = [p for p in store.phrases.values() if p.role in ("haan", "nahi") and len(p.real()) >= 2]
    selfrec: dict[str, int] = {}
    confusions: dict[str, list[tuple[str, float]]] = {}
    intra: list[float] = []
    for pool in (normal, confirm):
        if len(pool) < 2:
            continue
        for p in pool:
            hits, total = 0, 0
            others: dict[str, list[float]] = defaultdict(list)
            for s in p.real():
                ranked = rank(s.feats, pool, mode, exclude=s.id)
                if not ranked:
                    continue
                total += 1
                hits += ranked[0][0] == p.phrase_id
                for pid, d in ranked:
                    if pid == p.phrase_id:
                        intra.append(d)
                    else:
                        others[pid].append(d)
            if total:
                selfrec[p.phrase_id] = round(100 * hits / total)
            confusions[p.phrase_id] = sorted(
                ((pid, float(np.mean(ds))) for pid, ds in others.items()), key=lambda x: x[1]
            )[:3]

    ready = sum(1 for p in store.phrases.values() if len(p.real()) >= MIN_TAKES)
    if ready < MIN_PHRASES or len(intra) < 2:
        cal = fallback(default_cutoff)
    else:
        raw = float(np.mean(intra) + 2 * np.std(intra))
        cal = Calibration(
            cutoff_user=float(np.clip(raw, CLAMP[0] * default_cutoff, CLAMP[1] * default_cutoff)), from_loo=True
        )
    cal.self_recognition = selfrec
    cal.confusions = confusions
    cal.intra = intra
    return cal
