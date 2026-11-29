from __future__ import annotations

import numpy as np
import pytest

from app import audio
from app.engine import dtw, features
from tests import synth

RNG_SEED = 7


def _feats(x: np.ndarray, kind: str) -> np.ndarray:
    return features.extract_features(audio.prepare(x), kind)


def _check_stretch(kind: str) -> None:
    rng = np.random.default_rng(RNG_SEED)
    refs = {w: _feats(synth.word(w, rng, rate=1.0), kind) for w in ("paani", "dard", "madad")}
    for rate in (0.8, 1.2):
        q = _feats(synth.word("paani", rng, rate=rate), kind)
        d = {w: dtw.dist(q, f) for w, f in refs.items()}
        assert min(d, key=d.__getitem__) == "paani", (kind, rate, d)


def test_stretched_word_matches_itself_mfcc() -> None:
    _check_stretch("mfcc")


def test_stretched_word_matches_itself_wavlm() -> None:
    if not features.wavlm_available():
        pytest.skip("WavLM model not in MODEL_DIR (runs in the Docker image)")
    _check_stretch("wavlm")


def test_rows_are_unit_length() -> None:
    f = _feats(synth.word("dard"), "mfcc")
    assert f.shape[1] == 26
    np.testing.assert_allclose(np.linalg.norm(f, axis=1), 1.0, atol=1e-4)


def test_self_distance_zero_and_symmetric() -> None:
    rng = np.random.default_rng(1)
    a = _feats(synth.word("paani", rng), "mfcc")
    b = _feats(synth.word("dard", rng), "mfcc")
    assert dtw.dist(a, a) == pytest.approx(0.0, abs=1e-5)
    assert abs(dtw.dist(a, b) - dtw.dist(b, a)) < 0.05


def test_band_never_infinite_up_to_two_to_one() -> None:
    rng = np.random.default_rng(2)
    for n, m in [(100, 50), (50, 100), (37, 74), (10, 20), (1, 2), (3, 1)]:
        a = features.unit_rows(rng.standard_normal((n, 8)))
        b = features.unit_rows(rng.standard_normal((m, 8)))
        assert np.isfinite(dtw.dist(a, b)), (n, m)


def test_alignment_shape() -> None:
    rng = np.random.default_rng(3)
    a = features.unit_rows(rng.standard_normal((300, 8)))
    b = features.unit_rows(rng.standard_normal((150, 8)))
    al = dtw.alignment(a, b)
    assert al["rows"] <= 120 and al["cols"] <= 120
    assert al["frames_query"] == 300 and al["frames_stored"] == 150
    assert al["path"][0] == [0, 0]
