"""A synthetic speaker made from a local Hindi TTS voice (piper): slowed, muffled and varied per take.

Used only for clearly marked SYNTHETIC stand-in data (the demo seed and the synthetic eval speakers).
"""

from __future__ import annotations

import io
import json
import shutil
import subprocess
import wave
from math import gcd
from pathlib import Path

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parent.parent
VOICES = ROOT / "models" / "piper"
SR = 16000


def available(voice: str) -> bool:
    return shutil.which("piper") is not None and (VOICES / f"{voice}.onnx").exists()


def speak(
    text: str, voice: str, length: float, noise: float, noise_w: float
) -> np.ndarray:
    model = VOICES / f"{voice}.onnx"
    out = subprocess.run(
        [
            "piper",
            "-m",
            str(model),
            "--output-raw",
            "--length-scale",
            str(length),
            "--noise-scale",
            str(noise),
            "--noise-w-scale",
            str(noise_w),
        ],
        input=text.encode(),
        capture_output=True,
        check=True,
    ).stdout
    sr = int(
        json.loads(model.with_suffix(".onnx.json").read_text())["audio"]["sample_rate"]
    )
    x = np.frombuffer(out, dtype="<i2").astype(np.float32) / 32768
    g = gcd(SR, sr)
    return resample_poly(x, SR // g, sr // g).astype(np.float32)


def slur(
    x: np.ndarray, k: int, cutoff_hz: float = 2600, wobble: float = 0.25
) -> np.ndarray:
    """Muffle (low-pass), a slow wobble in loudness, a little breath noise, quiet lead-in and tail."""
    sos = butter(4, cutoff_hz + 300 * (k % 4), btype="low", fs=SR, output="sos")
    y = sosfilt(sos, x)
    t = np.arange(len(y)) / SR
    y = y * (1 - wobble * (0.5 + 0.5 * np.sin(2 * np.pi * (2.3 + 0.4 * (k % 5)) * t)))
    rng = np.random.default_rng(100 + k)
    y = y + rng.normal(0, 0.004, size=y.shape)
    pad = lambda s: rng.normal(0, 0.002, size=int(s * SR))  # noqa: E731
    y = np.concatenate([pad(0.3), y, pad(0.4)])
    return (0.8 * y / (np.abs(y).max() + 1e-9)).astype(np.float32)


def write_wav(path: Path, x: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    path.write_bytes(buf.getvalue())


def dysarthric(x: np.ndarray, seed: int, severity: float = 1.0) -> np.ndarray:
    """Harder, less regular speech for a "different day": uneven tempo in 120 ms pieces, a drawn-out piece,
    heavier muffling, a little room echo and background noise. `severity` scales all of it."""
    rng = np.random.default_rng(seed)
    piece = int(0.12 * SR)
    parts = []
    for i in range(0, len(x), piece):
        seg = x[i : i + piece]
        rate = float(np.clip(1 + severity * rng.normal(0, 0.18), 0.6, 1.5))
        up = 20
        parts.append(
            resample_poly(seg, up, max(1, int(round(up * rate)))).astype(np.float32)
        )
        if rng.random() < 0.08 * severity and len(seg) > 400:  # a drawn-out sound
            parts.append(seg[-int(0.06 * SR) :])
    y = np.concatenate(parts)
    sos = butter(
        4, max(1200.0, 2600 - 700 * severity), btype="low", fs=SR, output="sos"
    )
    y = sosfilt(sos, y)
    tail = (
        np.exp(-np.arange(int(0.25 * SR)) / (0.05 * SR))
        * rng.normal(0, 1, int(0.25 * SR))
        * 0.03
        * severity
    )
    tail[0] = 1.0
    y = np.convolve(y, tail)[: len(y)]
    p = float(np.mean(y**2)) or 1e-6
    pink = np.cumsum(rng.normal(0, 1, len(y)))
    pink = pink - np.convolve(pink, np.ones(400) / 400, mode="same")
    pink = pink / (np.std(pink) + 1e-9)
    y = y + pink * np.sqrt(p / 10 ** ((22 - 6 * severity) / 10))
    return (0.8 * y / (np.abs(y).max() + 1e-9)).astype(np.float32)
