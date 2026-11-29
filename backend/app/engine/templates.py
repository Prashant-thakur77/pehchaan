"""In-memory templates per phrase: enrol samples (always kept), confirmed samples (rotated), synthetic
copies (augmentation; never shown or counted) and one averaged template built along the DTW path."""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from . import dtw
from .features import unit_rows

MAX_REAL = 6


@dataclass
class Sample:
    id: str
    source: str  # enrol | confirmed | synthetic
    feats: np.ndarray
    created_at: float = 0.0
    parent: str | None = None  # for synthetic copies: the real sample they come from


@dataclass
class PhraseTemplates:
    phrase_id: str
    role: str | None = None  # None for normal phrases; haan | nahi | retract for system phrases
    samples: list[Sample] = field(default_factory=list)
    averaged: np.ndarray | None = None

    @property
    def is_system(self) -> bool:
        return self.role is not None

    def real(self) -> list[Sample]:
        return [s for s in self.samples if s.source != "synthetic"]

    def templates(self, exclude: str | None = None, with_average: bool = True) -> list[np.ndarray]:
        """Every feature matrix used for matching; `exclude` drops one real sample and its copies."""
        out = [s.feats for s in self.samples if s.id != exclude and s.parent != exclude]
        if with_average and self.averaged is not None:
            out.append(self.averaged)
        return out


def average_templates(mats: list[np.ndarray]) -> np.ndarray | None:
    """Align every sample to the longest one along its DTW path and average the frames mapped onto it."""
    if len(mats) < 2:
        return None
    ordered = sorted(mats, key=lambda m: m.shape[0], reverse=True)
    base = ordered[0]
    sums = base.astype(np.float64).copy()
    counts = np.ones(base.shape[0])
    for other in ordered[1:]:
        for i, j in dtw.path(other, base):
            sums[j] += other[i]
            counts[j] += 1
    return unit_rows(sums / counts[:, None])


class TemplateStore:
    def __init__(self) -> None:
        self.phrases: dict[str, PhraseTemplates] = {}

    def ensure(self, phrase_id: str, role: str | None = None) -> PhraseTemplates:
        p = self.phrases.get(phrase_id)
        if p is None:
            p = PhraseTemplates(phrase_id, role)
            self.phrases[phrase_id] = p
        else:
            p.role = role
        return p

    def add(self, phrase_id: str, sample: Sample, role: str | None = None) -> None:
        p = self.phrases.get(phrase_id) or self.ensure(phrase_id, role)
        p.samples.append(sample)

    def remove_phrase(self, phrase_id: str) -> None:
        self.phrases.pop(phrase_id, None)

    def clear(self, phrase_id: str) -> None:
        p = self.phrases.get(phrase_id)
        if p:
            p.samples.clear()
            p.averaged = None

    def remove_sample(self, sample_id: str) -> None:
        for p in self.phrases.values():
            before = len(p.samples)
            p.samples = [s for s in p.samples if s.id != sample_id and s.parent != sample_id]
            if len(p.samples) != before:
                self.rebuild_average(p.phrase_id)

    def rotate_confirmed(self, phrase_id: str, max_real: int = MAX_REAL) -> list[str]:
        """Drop the oldest confirmed samples until at most `max_real` real samples remain.
        Enrol samples are never dropped. Returns the removed sample ids."""
        p = self.phrases.get(phrase_id)
        if p is None:
            return []
        removed: list[str] = []
        confirmed = sorted((s for s in p.samples if s.source == "confirmed"), key=lambda s: s.created_at)
        n_enrol = sum(1 for s in p.samples if s.source == "enrol")
        budget = max(0, max_real - n_enrol)
        while len(confirmed) > budget:
            old = confirmed.pop(0)
            removed.append(old.id)
        if removed:
            gone = set(removed)
            p.samples = [s for s in p.samples if s.id not in gone and s.parent not in gone]
        return removed

    def rebuild_average(self, phrase_id: str) -> None:
        p = self.phrases.get(phrase_id)
        if p is not None:
            p.averaged = average_templates([s.feats for s in p.real()])

    def snapshot(self) -> TemplateStore:
        """A shallow copy (new lists, same immutable feature arrays) for long read-only work like LOO."""
        copy = TemplateStore()
        for pid, p in self.phrases.items():
            copy.phrases[pid] = PhraseTemplates(pid, p.role, list(p.samples), p.averaged)
        return copy

    def ready(self, min_samples: int = 2) -> list[PhraseTemplates]:
        """Non-system phrases with at least `min_samples` real samples."""
        return [p for p in self.phrases.values() if not p.is_system and len(p.real()) >= min_samples]

    def by_role(self, role: str) -> PhraseTemplates | None:
        return next((p for p in self.phrases.values() if p.role == role), None)
