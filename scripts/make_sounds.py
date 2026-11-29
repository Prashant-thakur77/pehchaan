"""Generate the two alert sounds (simple tones, no third-party audio) into frontend/public/sounds/."""

from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

SR = 22050
OUT = Path(__file__).resolve().parent.parent / "frontend" / "public" / "sounds"


def tone(freq: float, secs: float, amp: float) -> np.ndarray:
    t = np.arange(int(SR * secs)) / SR
    env = np.minimum(1, np.minimum(t / 0.01, (secs - t) / 0.08))
    return (
        amp
        * env
        * (np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(4 * np.pi * freq * t))
        / 1.3
    )


def write(name: str, x: np.ndarray) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def gap(secs: float) -> np.ndarray:
    return np.zeros(int(SR * secs))


if __name__ == "__main__":
    write(
        "chime.wav",
        np.concatenate([tone(880, 0.18, 0.5), gap(0.04), tone(1318.5, 0.35, 0.5)]),
    )
    beep = np.concatenate(
        [tone(988, 0.16, 0.8), gap(0.06), tone(740, 0.16, 0.8), gap(0.25)]
    )
    write("urgent.wav", np.concatenate([beep, beep]))
