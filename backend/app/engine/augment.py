"""Synthetic templates for one enrol sample: speed x0.9 and x1.1, each with white noise at 20 dB SNR."""

from __future__ import annotations

import zlib

import numpy as np
from scipy.signal import resample_poly

SPEEDS = (0.9, 1.1)
SNR_DB = 20.0


def speed(wav: np.ndarray, factor: float) -> np.ndarray:
    """Play `factor` times faster (shorter clip, higher pitch), like a tape speed change."""
    up, down = 10, int(round(10 * factor))
    return resample_poly(wav, up, down).astype(np.float32)


def add_noise(wav: np.ndarray, snr_db: float, rng: np.random.Generator) -> np.ndarray:
    power = float(np.mean(wav.astype(np.float64) ** 2))
    if power <= 0:
        return wav
    std = np.sqrt(power / 10 ** (snr_db / 10))
    return (wav + rng.normal(0.0, std, size=wav.shape)).astype(np.float32)


def synthetic(wav: np.ndarray) -> list[np.ndarray]:
    """Deterministic for the same clip, so a restart rebuilds identical templates."""
    rng = np.random.default_rng(zlib.crc32(np.ascontiguousarray(wav[:4000]).tobytes()))
    return [add_noise(speed(wav, f), SNR_DB, rng) for f in SPEEDS]
