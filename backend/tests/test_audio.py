from __future__ import annotations

import numpy as np
import pytest

from app import audio
from tests import synth


def test_silence_is_too_short() -> None:
    assert audio.quality(synth.silence(1.5)) == "too_short"


def test_clipped_sine() -> None:
    x = np.clip(synth.tone(1.0, amp=1.5), -1, 1)
    assert audio.quality(x) == "clipped"


def test_seven_second_tone_is_too_long() -> None:
    assert audio.quality(synth.tone(7.0)) == "too_long"


def test_very_quiet_tone_is_too_quiet() -> None:
    assert audio.quality(synth.tone(1.0, amp=0.008)) == "too_quiet"


def test_good_word_passes() -> None:
    assert audio.quality(synth.word("paani")) is None


def test_44k_stereo_becomes_16k_mono() -> None:
    sr = 44100
    t = np.arange(sr) / sr
    x = (0.3 * np.sin(2 * np.pi * 300 * t)).astype(np.float32)
    out = audio.decode_wav(synth.wav_bytes(x, sr=sr, channels=2))
    assert out.dtype == np.float32
    assert out.ndim == 1
    assert abs(len(out) - 16000) <= 2


def test_trim_keeps_100ms_padding() -> None:
    x = synth.tone(1.0, amp=0.5, pad_s=1.0)  # 1 s silence, 1 s tone, 1 s silence
    out = audio.trim(x)
    assert abs(len(out) / audio.SR - 1.2) < 0.05


def test_bad_bytes_raise() -> None:
    with pytest.raises(audio.AudioError):
        audio.decode_wav(b"not a wav file at all")


def test_normalise_peak_minus_1_dbfs() -> None:
    out = audio.normalise(synth.tone(0.5, amp=0.2))
    assert abs(float(np.abs(out).max()) - 10 ** (-1 / 20)) < 1e-3


def test_peaks_shape() -> None:
    p = audio.peaks(synth.word("dard"), 24)
    assert len(p) == 24 and max(p) == pytest.approx(1.0, abs=1e-3)


def test_voiced_fraction_tells_speech_like_sound_from_noise() -> None:
    word = synth.word("paani")
    assert audio.voiced_fraction(word) > audio.MIN_VOICED_CONFIRM
    for k, level in enumerate((0.02, 0.1, 0.3)):
        assert audio.voiced_fraction(synth.noise(1.5, level, seed=k)) < audio.MIN_VOICED_MATCH
    assert audio.voiced_fraction(synth.silence(1.0)) == 0.0
