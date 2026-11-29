"""Frame features for matching. `extract_features` is the only entry point; rows are L2-normalised.

wavlm: WavLM base plus, hidden layer 12, one frame per 20 ms (768 dims), loaded from MODEL_DIR offline.
mfcc:  13 cepstra + 13 deltas (25 ms window, 10 ms hop, 26 mel filters), per-utterance CMVN.
"""

from __future__ import annotations

import logging
import os
import threading
from functools import lru_cache
from typing import Any

import numpy as np

from ..config import settings

log = logging.getLogger("pehchaan.features")

SR = 16000
WAVLM_DIR = "wavlm-base-plus"
WAVLM_LAYER = 12

_lock = threading.Lock()
_model: dict[str, Any] = {}


class FeatureError(RuntimeError):
    """Features could not be computed (e.g. the WavLM model is missing)."""


def wavlm_available() -> bool:
    return (settings.model_dir / WAVLM_DIR / "config.json").exists()


def active_kind() -> str:
    """The feature kind actually in use: wavlm only when asked for and the model is present."""
    if settings.features == "wavlm" and wavlm_available():
        return "wavlm"
    return "mfcc"


def unit_rows(f: np.ndarray) -> np.ndarray:
    f = np.asarray(f, dtype=np.float32)
    return f / (np.linalg.norm(f, axis=1, keepdims=True) + 1e-9)


def extract_features(wav: np.ndarray, kind: str | None = None) -> np.ndarray:
    """(T, D) float32, each row unit length."""
    kind = kind or active_kind()
    if kind == "wavlm":
        return _wavlm(wav)
    return _mfcc(wav)


# ---------------- WavLM ----------------


def _load_wavlm() -> dict[str, Any]:
    if _model:
        return _model
    path = settings.model_dir / WAVLM_DIR
    if not (path / "config.json").exists():
        raise FeatureError(f"WavLM model not found in {path}")
    import torch
    from transformers import AutoFeatureExtractor, AutoModel

    torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))
    fe = AutoFeatureExtractor.from_pretrained(path, local_files_only=True)
    model = AutoModel.from_pretrained(path, local_files_only=True).eval()
    _model.update(
        torch=torch,
        fe=fe,
        model=model,
        params=int(sum(p.numel() for p in model.parameters())),
    )
    log.info("WavLM loaded from %s (%d params)", path, _model["params"])
    return _model


def wavlm_info() -> dict[str, Any]:
    m = _model
    return {
        "name": "microsoft/wavlm-base-plus",
        "layer": WAVLM_LAYER,
        "params": m.get("params"),
        "device": "cpu",
    }


def _wavlm(wav: np.ndarray) -> np.ndarray:
    with _lock:
        m = _load_wavlm()
        torch = m["torch"]
        with torch.no_grad():
            inp = m["fe"](wav, sampling_rate=SR, return_tensors="pt")
            out = m["model"](**inp, output_hidden_states=True)
            f = out.hidden_states[WAVLM_LAYER][0].float().cpu().numpy()
    return unit_rows(f)


# ---------------- MFCC (numpy) ----------------

_FRAME_LEN = int(round(SR * 0.025))
_HOP = int(round(SR * 0.010))
_N_FFT = 1 << (_FRAME_LEN - 1).bit_length()
_N_FILTERS = 26
_N_MFCC = 13
_LIFTER = 22


def pre_emphasis(x: np.ndarray, coeff: float = 0.97) -> np.ndarray:
    x = np.asarray(x, dtype=np.float64)
    if x.size == 0:
        return x
    return np.append(x[0], x[1:] - coeff * x[:-1])


def frame_signal(x: np.ndarray, frame_len: int, hop: int) -> np.ndarray:
    n = len(x)
    n_frames = 1 + int(np.ceil(max(0, n - frame_len) / hop))
    pad = (n_frames - 1) * hop + frame_len - n
    padded = np.concatenate([x, np.zeros(max(0, pad))])
    idx = np.arange(frame_len)[None, :] + hop * np.arange(n_frames)[:, None]
    return padded[idx]


def hz_to_mel(hz: np.ndarray | float) -> np.ndarray:
    return 2595.0 * np.log10(1.0 + np.asarray(hz, dtype=np.float64) / 700.0)


def mel_to_hz(mel: np.ndarray | float) -> np.ndarray:
    return 700.0 * (10.0 ** (np.asarray(mel, dtype=np.float64) / 2595.0) - 1.0)


@lru_cache(maxsize=4)
def mel_filterbank(n_filters: int = _N_FILTERS, n_fft: int = _N_FFT, sr: int = SR) -> np.ndarray:
    n_bins = n_fft // 2 + 1
    fft_freqs = np.linspace(0, sr / 2, n_bins)
    hz = mel_to_hz(np.linspace(hz_to_mel(0.0), hz_to_mel(sr / 2), n_filters + 2))
    bank = np.zeros((n_filters, n_bins))
    for k in range(n_filters):
        left, center, right = hz[k], hz[k + 1], hz[k + 2]
        rising = (fft_freqs - left) / (center - left)
        falling = (right - fft_freqs) / (right - center)
        bank[k] = np.clip(np.minimum(rising, falling), 0.0, None)
    return bank


@lru_cache(maxsize=4)
def _dct_basis(n_in: int, n_out: int) -> np.ndarray:
    k = np.arange(n_out)[:, None]
    i = np.arange(n_in)[None, :]
    basis = np.cos(np.pi * k * (2 * i + 1) / (2 * n_in))
    scale = np.full(n_out, np.sqrt(2.0 / n_in))
    scale[0] = np.sqrt(1.0 / n_in)
    return (basis * scale[:, None]).T


def deltas(feats: np.ndarray, N: int = 2) -> np.ndarray:
    denom = 2 * sum(n * n for n in range(1, N + 1))
    padded = np.pad(feats, ((N, N), (0, 0)), mode="edge")
    T = feats.shape[0]
    out = np.zeros_like(feats, dtype=np.float64)
    for n in range(1, N + 1):
        out += n * (padded[N + n : N + n + T] - padded[N - n : N - n + T])
    return out / denom


def mfcc_raw(wav: np.ndarray) -> np.ndarray:
    """(T, 13) liftered MFCCs, before normalisation."""
    frames = frame_signal(pre_emphasis(wav), _FRAME_LEN, _HOP) * np.hamming(_FRAME_LEN)
    pspec = (np.abs(np.fft.rfft(frames, n=_N_FFT, axis=1)) ** 2) / _N_FFT
    energies = pspec @ mel_filterbank().T
    log_e = np.log(np.maximum(energies, np.finfo(float).eps))
    cep = log_e @ _dct_basis(_N_FILTERS, _N_MFCC)
    lift = 1 + (_LIFTER / 2) * np.sin(np.pi * np.arange(_N_MFCC) / _LIFTER)
    return cep * lift


def _mfcc(wav: np.ndarray) -> np.ndarray:
    c = mfcc_raw(wav)
    f = np.hstack([c, deltas(c)])
    f = (f - f.mean(axis=0, keepdims=True)) / (f.std(axis=0, keepdims=True) + 1e-8)
    return unit_rows(f)
