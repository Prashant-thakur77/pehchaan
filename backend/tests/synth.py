"""Synthetic tone "words" so tests need no recordings or models.

Each word is a list of (frequency Hz, relative duration) segments. Every take varies speaking rate, pitch,
harmonic balance, loudness and surrounding silence, which gives DTW real warping to cope with.
"""

from __future__ import annotations

import io

import numpy as np
import soundfile as sf

SR = 16000

VOCAB: dict[str, list[tuple[float, float]]] = {
    "haan": [(300, 1.0), (600, 1.0)],
    "nahi": [(500, 2.0)],
    "paani": [(250, 1.0), (400, 1.0), (650, 1.0)],
    "dard": [(650, 1.0), (400, 1.0), (250, 1.0)],
    "bathroom": [(350, 1.0), (900, 0.5), (350, 1.0)],
    "madad": [(800, 1.5), (450, 1.0)],
    "bhookh": [(1000, 0.6), (200, 1.4)],
    "galat": [(450, 1.0), (450, 0.3), (700, 1.0)],
    "theek": [(1200, 1.0), (700, 1.0), (1200, 1.0)],
}


def word(
    name: str,
    rng: np.random.Generator | None = None,
    rate: float | None = None,
    base_s: float = 0.6,
    variation: float = 1.0,
    snr_db: float | None = 30.0,
    amp: float | None = None,
) -> np.ndarray:
    rng = rng or np.random.default_rng(0)
    segs = VOCAB[name]
    r = rate if rate is not None else float(np.exp(rng.uniform(-0.2, 0.2) * variation))
    pitch = float(np.exp(rng.uniform(-0.04, 0.04) * variation))
    h2 = 0.5 + rng.uniform(-0.2, 0.2) * variation
    h3 = 0.25 + rng.uniform(-0.1, 0.1) * variation
    total = sum(d for _, d in segs)
    track = [np.full(max(1, int(SR * base_s * r * d / total)), f * pitch) for f, d in segs]
    freq = np.concatenate(track)
    g = int(0.02 * SR)
    freq = np.convolve(np.pad(freq, g, mode="edge"), np.ones(g) / g, mode="same")[g:-g]
    phase = 2 * np.pi * np.cumsum(freq) / SR
    tone = np.sin(phase) + h2 * np.sin(2 * phase) + h3 * np.sin(3 * phase)
    att = min(len(tone) // 4, int(0.03 * SR))
    env = np.ones(len(tone))
    env[:att] = np.linspace(0, 1, att)
    env[len(tone) - att :] = np.linspace(1, 0, att)
    voice = tone / 1.75 * env * (amp if amp is not None else rng.uniform(0.4, 0.8))
    lead = np.zeros(int(SR * rng.uniform(0.2, 0.35)))
    tail = np.zeros(int(SR * rng.uniform(0.2, 0.35)))
    sig = np.concatenate([lead, voice, tail])
    if snr_db is not None:
        p = np.mean(voice**2)
        sig = sig + rng.normal(0, np.sqrt(p / 10 ** (snr_db / 10)), size=sig.shape)
    return sig.astype(np.float32)


def tone(seconds: float, freq: float = 440.0, amp: float = 0.5, pad_s: float = 0.5) -> np.ndarray:
    t = np.arange(int(seconds * SR)) / SR
    pad = np.zeros(int(pad_s * SR))
    return np.concatenate([pad, amp * np.sin(2 * np.pi * freq * t), pad]).astype(np.float32)


def silence(seconds: float = 1.0) -> np.ndarray:
    return np.zeros(int(seconds * SR), dtype=np.float32)


def noise(seconds: float = 1.0, level: float = 0.01, seed: int = 0) -> np.ndarray:
    return (np.random.default_rng(seed).standard_normal(int(seconds * SR)) * level).astype(np.float32)


def wav_bytes(x: np.ndarray, sr: int = SR, channels: int = 1) -> bytes:
    data = np.stack([x] * channels, axis=1) if channels > 1 else x
    buf = io.BytesIO()
    sf.write(buf, data, sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()
