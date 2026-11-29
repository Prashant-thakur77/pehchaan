from __future__ import annotations

import zlib

import numpy as np
import pytest

from app.engine import Engine, augment, calibrate, decide
from app.engine.features import unit_rows
from app.engine.templates import Sample, TemplateStore, average_templates

TH = decide.Thresholds(cutoff=0.30, margin=0.056)
D = 16


def pattern(seed: int, n: int = 40) -> np.ndarray:
    """A smooth random "word": a slowly varying path through feature space."""
    rng = np.random.default_rng(seed)
    knots = rng.standard_normal((5, D))
    t = np.linspace(0, 4, n)
    rows = np.stack([np.interp(t, np.arange(5), knots[:, k]) for k in range(D)], axis=1)
    return unit_rows(rows)


def take(base: np.ndarray, seed: int, noise: float = 0.08, stretch: float = 1.0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = max(4, int(round(base.shape[0] * stretch)))
    idx = np.linspace(0, base.shape[0] - 1, n)
    rows = np.stack([np.interp(idx, np.arange(base.shape[0]), base[:, k]) for k in range(D)], axis=1)
    return unit_rows(rows + noise * rng.standard_normal(rows.shape))


def store_with(words: dict[str, np.ndarray], takes: int = 3, roles: dict[str, str] | None = None) -> TemplateStore:
    roles = roles or {}
    st = TemplateStore()
    for pid, base in words.items():
        st.ensure(pid, roles.get(pid))
        for k in range(takes):
            st.add(
                pid,
                Sample(
                    f"{pid}-{k}",
                    "enrol",
                    take(base, zlib.crc32(f"{pid}{k}".encode()) % 1000, stretch=0.9 + 0.1 * k),
                    k,
                ),
            )
        st.rebuild_average(pid)
    return st


WORDS = {"paani": pattern(1), "dard": pattern(2), "madad": pattern(3), "bhookh": pattern(4)}


def test_confident_when_one_phrase_is_clearly_nearest() -> None:
    st = store_with(WORDS)
    r = decide.match(take(WORDS["dard"], 99), st, TH)
    assert r.outcome == "confident"
    assert r.ranked[0][0] == "dard"
    assert r.margin >= TH.margin


def test_ambiguous_when_two_are_close() -> None:
    twin = unit_rows(WORDS["paani"] + 0.01 * np.random.default_rng(5).standard_normal(WORDS["paani"].shape))
    st = store_with({**WORDS, "paani2": twin})
    r = decide.match(take(WORDS["paani"], 77), st, TH)
    assert r.outcome == "ambiguous"
    assert {r.ranked[0][0], r.ranked[1][0]} == {"paani", "paani2"}


def test_caution_changes_the_margin_needed() -> None:
    st = store_with(WORDS)
    q = take(WORDS["dard"], 98)
    r = decide.match(q, st, TH, caution="savdhan")
    assert r.margin_used == pytest.approx(TH.margin * 1.5)
    assert decide.match(q, st, TH, caution="tez").margin_used == pytest.approx(TH.margin * 0.6)


def test_reject_when_everything_is_far() -> None:
    st = store_with(WORDS)
    r = decide.match(pattern(500), st, TH)
    assert r.outcome == "reject"


def test_haan_and_nahi_never_in_match_candidates() -> None:
    words = {**WORDS, "sys-haan": pattern(10), "sys-nahi": pattern(11)}
    st = store_with(words, roles={"sys-haan": "haan", "sys-nahi": "nahi"})
    r = decide.match(take(words["sys-haan"], 3), st, TH)
    ids = [pid for pid, _ in r.ranked]
    assert "sys-haan" not in ids and "sys-nahi" not in ids
    assert r.outcome == "reject"


def test_confirm_answers() -> None:
    words = {**WORDS, "sys-haan": pattern(10), "sys-nahi": pattern(11)}
    st = store_with(words, roles={"sys-haan": "haan", "sys-nahi": "nahi"})
    assert decide.answer(take(words["sys-haan"], 51), st, TH) == "haan"
    assert decide.answer(take(words["sys-nahi"], 52), st, TH) == "nahi"
    assert decide.answer(pattern(600), st, TH) == "unknown"
    # a match phrase must never be taken as a yes
    assert decide.answer(take(WORDS["paani"], 53), st, TH) == "unknown"


def test_confirm_not_ready_without_haan_nahi() -> None:
    st = store_with(WORDS)
    with pytest.raises(decide.ConfirmNotReady):
        decide.answer(take(WORDS["paani"], 1), st, TH)


def test_teach_more_with_fewer_than_two_ready_phrases() -> None:
    st = store_with({"paani": WORDS["paani"]})
    st.ensure("dard")
    st.add("dard", Sample("d0", "enrol", take(WORDS["dard"], 1)))  # only 1 sample: not ready
    with pytest.raises(decide.TeachMore):
        decide.match(take(WORDS["paani"], 2), st, TH)


def test_confirmed_rotation_keeps_enrol_and_max_six() -> None:
    st = store_with({"paani": WORDS["paani"]})
    for k in range(5):
        st.add("paani", Sample(f"c{k}", "confirmed", take(WORDS["paani"], 200 + k), created_at=100 + k))
        st.rotate_confirmed("paani")
    real = st.phrases["paani"].real()
    assert len(real) == 6
    assert sum(s.source == "enrol" for s in real) == 3
    assert {s.id for s in real if s.source == "confirmed"} == {"c2", "c3", "c4"}


def test_cutoff_falls_back_until_three_by_three_then_loo_clamped() -> None:
    two = store_with({"paani": WORDS["paani"], "dard": WORDS["dard"]})
    cal = calibrate.loo(two, 0.30)
    assert cal.from_loo is False and cal.cutoff_user == 0.30
    st = store_with(WORDS)
    cal = calibrate.loo(st, 0.30)
    assert cal.from_loo is True
    assert 0.15 <= cal.cutoff_user <= 0.45
    assert set(cal.self_recognition) == set(WORDS)
    assert all(v == 100 for v in cal.self_recognition.values())
    tiny = calibrate.loo(st, 10.0)  # intra distances are far below 0.5 x 10, so the clamp holds
    assert tiny.cutoff_user == pytest.approx(5.0)


def test_confusions_name_the_nearest_other_phrase() -> None:
    twin = unit_rows(WORDS["paani"] + 0.05 * np.random.default_rng(6).standard_normal(WORDS["paani"].shape))
    st = store_with({**WORDS, "paani2": twin})
    cal = calibrate.loo(st, 0.30)
    assert cal.confusions["paani"][0][0] == "paani2"


def test_average_template_has_longest_length_and_unit_rows() -> None:
    mats = [take(WORDS["paani"], k, stretch=s) for k, s in enumerate((0.8, 1.0, 1.3))]
    avg = average_templates(mats)
    assert avg is not None
    assert avg.shape == max(mats, key=len).shape
    np.testing.assert_allclose(np.linalg.norm(avg, axis=1), 1.0, atol=1e-4)


def test_augment_speeds_and_noise() -> None:
    wav = np.sin(np.linspace(0, 2000, 16000)).astype(np.float32) * 0.5
    slow, fast = augment.synthetic(wav)
    assert len(slow) == pytest.approx(16000 / 0.9, rel=0.01)
    assert len(fast) == pytest.approx(16000 / 1.1, rel=0.01)
    again = augment.synthetic(wav)
    np.testing.assert_array_equal(slow, again[0])  # deterministic


def test_pct_is_display_only_and_monotonic() -> None:
    vals = [decide.pct(d, 0.3) for d in (0.0, 0.1, 0.15, 0.3, 0.6)]
    assert vals == sorted(vals, reverse=True)
    assert vals[2] == 50


def test_engine_adapts_with_confirmed_samples_and_rotates() -> None:
    eng = Engine(kind="mfcc", use_augment=False)
    for pid, base in WORDS.items():
        for k in range(3):
            eng.add_sample(pid, f"{pid}{k}", "enrol", np.zeros(10, np.float32), feats=take(base, k))
    removed: list[str] = []
    for k in range(4):
        removed += eng.add_sample(
            "paani",
            f"c{k}",
            "confirmed",
            np.zeros(10, np.float32),
            created_at=1000 + k,
            feats=take(WORDS["paani"], 300 + k),
        )
    assert removed == ["c0"]
    assert eng.counts("paani") == 6


def test_confirm_refuses_a_clip_nearer_to_one_of_their_phrases_than_to_haan() -> None:
    # a phrase whose sound starts like haan: a repeat of it must never count as yes
    haanish = unit_rows(pattern(10) + 0.25 * np.random.default_rng(9).standard_normal((40, D)))
    words = {**WORDS, "sys-haan": pattern(10), "sys-nahi": pattern(11), "haanish": haanish}
    st = store_with(words, roles={"sys-haan": "haan", "sys-nahi": "nahi"})
    loose = decide.Thresholds(cutoff=2.0, margin=0.0)
    assert decide.answer(take(haanish, 61, noise=0.02), st, loose) == "unknown"
    assert decide.answer(take(words["sys-haan"], 62, noise=0.02), st, loose) == "haan"
