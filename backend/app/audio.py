"""Audio in: decode WAV to float32 16 kHz mono, trim silence, normalise loudness, quality checks, peaks."""

from __future__ import annotations

import io
from math import gcd

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

SR = 16000
FRAME = SR // 50  # 20 ms
PAD = int(0.1 * SR)  # 100 ms kept on each side of the speech
MIN_KEEP = int(0.1 * SR)  # a trimmed clip shorter than this keeps the original
MIN_SPEECH_S = 0.3
MAX_SPEECH_S = 6.0
MIN_SPEECH_RMS = 0.01
CLIP_LEVEL = 0.99
CLIP_SHARE = 0.01
PEAK_TARGET = 10 ** (-1 / 20)  # -1 dBFS
# "Is this speech?": the share of 40 ms frames with a clear pitch (70-400 Hz). Measured on real dysarthric
# speech (TORGO) and noise: noise never went above 0.07, real yes / no never below 0.13.
MIN_VOICED_MATCH = 0.08
MIN_VOICED_CONFIRM = 0.10


class AudioError(ValueError):
    """The upload is not a readable WAV."""


def decode_wav(data: bytes) -> np.ndarray:
    """Any WAV (rate, channels, PCM16/float) -> float32 mono at 16 kHz."""
    if not data:
        raise AudioError("empty upload")
    try:
        wav, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    except (RuntimeError, sf.LibsndfileError, TypeError, ValueError) as exc:
        raise AudioError(str(exc)) from exc
    if wav.size == 0:
        raise AudioError("no samples")
    mono = wav.mean(axis=1)
    return resample(mono, int(sr), SR)


def resample(wav: np.ndarray, sr_from: int, sr_to: int = SR) -> np.ndarray:
    if sr_from == sr_to:
        return np.ascontiguousarray(wav, dtype=np.float32)
    g = gcd(sr_from, sr_to)
    return resample_poly(wav, sr_to // g, sr_from // g).astype(np.float32)


def frame_rms(wav: np.ndarray, frame: int = FRAME) -> np.ndarray:
    n = len(wav) // frame
    if n == 0:
        return np.zeros(0, dtype=np.float64)
    x = wav[: n * frame].astype(np.float64).reshape(n, frame)
    return np.sqrt((x**2).mean(axis=1))


def speech_threshold(rms: np.ndarray) -> float:
    """max(noise x 3, 0.003), noise = 10th-percentile frame RMS.

    When the clip is nearly all sound (little silence to estimate noise from), the 10th percentile is
    itself speech; the threshold is then capped at half the loudest frame so speech is still found.
    """
    if rms.size == 0:
        return 0.003
    noise = float(np.percentile(rms, 10))
    thr = max(noise * 3.0, 0.003)
    top = float(rms.max())
    if top > 0.02:
        thr = min(thr, 0.5 * top)
    return thr


def speech_bounds(wav: np.ndarray) -> tuple[int, int] | None:
    """Sample range [start, end) of the loud frames, without padding. None if nothing is loud."""
    rms = frame_rms(wav)
    loud = np.flatnonzero(rms > speech_threshold(rms))
    if loud.size == 0:
        return None
    return int(loud[0] * FRAME), int((loud[-1] + 1) * FRAME)


def trim(wav: np.ndarray) -> np.ndarray:
    """Cut leading and trailing silence, keeping 100 ms around the speech."""
    b = speech_bounds(wav)
    if b is None:
        return wav
    a, z = max(0, b[0] - PAD), min(len(wav), b[1] + PAD)
    out = wav[a:z]
    return out if len(out) >= MIN_KEEP else wav


def normalise(wav: np.ndarray) -> np.ndarray:
    """Peak to -1 dBFS (skipped for near-silence, so noise is not blown up)."""
    if wav.size == 0:
        return wav
    rms = float(np.sqrt(np.mean(wav.astype(np.float64) ** 2)))
    peak = float(np.abs(wav).max())
    if rms < 1e-4 or peak <= 0:
        return wav
    return (wav * (PEAK_TARGET / peak)).astype(np.float32)


def speech_seconds(wav: np.ndarray) -> float:
    b = speech_bounds(wav)
    return 0.0 if b is None else (b[1] - b[0]) / SR


def quality(wav: np.ndarray) -> str | None:
    """First failing enrolment check on the decoded (not normalised) clip, or None if it is fine."""
    b = speech_bounds(wav)
    seconds = 0.0 if b is None else (b[1] - b[0]) / SR
    if b is None or seconds < MIN_SPEECH_S:
        return "too_short"
    if seconds > MAX_SPEECH_S:
        return "too_long"
    speech = wav[b[0] : b[1]].astype(np.float64)
    if float(np.sqrt(np.mean(speech**2))) < MIN_SPEECH_RMS:
        return "too_quiet"
    if float(np.mean(np.abs(wav) >= CLIP_LEVEL)) > CLIP_SHARE:
        return "clipped"
    return None


def voiced_fraction(wav: np.ndarray, sr: int = SR) -> float:
    """Share of 40 ms frames (inside the speech span) whose autocorrelation shows a pitch between 70 and
    400 Hz with strength > 0.5. Speech has voiced sounds; hiss, fans and noise do not."""
    b = speech_bounds(wav)
    if b is None:
        return 0.0
    x = wav[b[0] : b[1]].astype(np.float64)
    frame, hop = int(0.04 * sr), int(0.02 * sr)
    if len(x) < frame:
        return 0.0
    idx = np.arange(frame)[None, :] + hop * np.arange(1 + (len(x) - frame) // hop)[:, None]
    f = x[idx]
    f = f - f.mean(axis=1, keepdims=True)
    energy = (f**2).sum(axis=1)
    f = f[energy > 1e-6]
    if not len(f):
        return 0.0
    spec = np.fft.rfft(f, n=2 * frame, axis=1)
    ac = np.fft.irfft(np.abs(spec) ** 2, axis=1)[:, :frame]
    lo, hi = sr // 400, sr // 70
    strength = ac[:, lo:hi].max(axis=1) / ac[:, 0]
    return float(np.mean(strength > 0.5))


def prepare(wav: np.ndarray) -> np.ndarray:
    """What the engine sees: trimmed, normalised, at most 6 s (+ padding)."""
    out = normalise(trim(wav))
    return out[: int((MAX_SPEECH_S + 0.2) * SR)]


def peaks(wav: np.ndarray, n: int = 48) -> list[float]:
    """Waveform shape for display: the loudest sample in each of n chunks, scaled to 0..1."""
    if wav.size == 0:
        return [0.0] * n
    chunks = np.array_split(np.abs(wav), n)
    p = np.array([float(c.max()) if c.size else 0.0 for c in chunks])
    return (p / (p.max() + 1e-9)).round(3).tolist()


def to_wav_bytes(wav: np.ndarray, sr: int = SR) -> bytes:
    buf = io.BytesIO()
    sf.write(buf, np.clip(wav, -1, 1), sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()
