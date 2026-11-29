"""Cosine DTW between two frame sequences (rows unit length).

Cost of a cell is 1 - S[i, j] with S = A @ B.T; steps (1,0), (0,1), (1,1); the total is divided by n + m
so clips of different lengths are comparable. A Sakoe-Chiba band of max(|n-m|, ceil(0.25 max(n, m)))
keeps the path near the diagonal and the end cell always reachable.
"""

from __future__ import annotations

import base64
import math

import numpy as np
from numba import njit

ALIGN_MAX = 120  # largest side of the similarity picture sent to the browser


def band_for(n: int, m: int) -> int:
    return max(abs(n - m), math.ceil(0.25 * max(n, m)))


@njit(cache=True)
def _accumulate(S: np.ndarray, band: int) -> np.ndarray:
    n, m = S.shape
    D = np.full((n + 1, m + 1), np.inf)
    D[0, 0] = 0.0
    for i in range(1, n + 1):
        lo = max(1, i - band)
        hi = min(m, i + band)
        for j in range(lo, hi + 1):
            best = D[i - 1, j - 1]
            if D[i - 1, j] < best:
                best = D[i - 1, j]
            if D[i, j - 1] < best:
                best = D[i, j - 1]
            D[i, j] = (1.0 - S[i - 1, j - 1]) + best
    return D


@njit(cache=True)
def dtw_cost(S: np.ndarray, band: int) -> float:
    n, m = S.shape
    D = _accumulate(S, band)
    return D[n, m] / (n + m)


@njit(cache=True)
def dtw_path(S: np.ndarray, band: int) -> np.ndarray:
    """The alignment path behind dtw_cost, start to end, as (query frame, stored frame) pairs."""
    n, m = S.shape
    D = _accumulate(S, band)
    path = np.zeros((n + m, 2), dtype=np.int32)
    i, j, k = n, m, 0
    while i > 0 and j > 0:
        path[k, 0] = i - 1
        path[k, 1] = j - 1
        k += 1
        a, b, c = D[i - 1, j - 1], D[i - 1, j], D[i, j - 1]
        if a <= b and a <= c:
            i -= 1
            j -= 1
        elif b <= c:
            i -= 1
        else:
            j -= 1
    return path[:k][::-1]


def similarity(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    return np.ascontiguousarray(a @ b.T, dtype=np.float64)


def dist(a: np.ndarray, b: np.ndarray) -> float:
    if a.shape[0] == 0 or b.shape[0] == 0:
        return float("inf")
    return float(dtw_cost(similarity(a, b), band_for(a.shape[0], b.shape[0])))


def path(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    return dtw_path(similarity(a, b), band_for(a.shape[0], b.shape[0]))


def alignment(a: np.ndarray, b: np.ndarray, max_side: int = ALIGN_MAX) -> dict[str, object]:
    """Similarity picture (query x stored, shrunk for the browser) with the DTW path drawn on it."""
    S = similarity(a, b)
    p = dtw_path(S, band_for(S.shape[0], S.shape[1]))
    n, m = S.shape
    si, sj = max(1, math.ceil(n / max_side)), max(1, math.ceil(m / max_side))
    small = S[::si, ::sj]
    img = np.clip(small, 0, 1)
    pts = sorted({(int(i) // si, int(j) // sj) for i, j in p})
    return {
        "rows": int(small.shape[0]),
        "cols": int(small.shape[1]),
        "sim": base64.b64encode((img * 255).astype(np.uint8).tobytes()).decode(),
        "path": [list(q) for q in pts],
        "frames_query": int(n),
        "frames_stored": int(m),
    }
