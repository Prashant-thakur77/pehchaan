"""Helpers for API tests: wait for the engine, generate takes, upload and enrol."""

from __future__ import annotations

import time

import numpy as np
from fastapi.testclient import TestClient

from app import state
from tests import synth

WORD_FOR = {
    "sys-haan": "haan",
    "sys-nahi": "nahi",
    "sys-galat": "galat",
    "paani": "paani",
    "dard": "dard",
    "bathroom": "bathroom",
    "madad": "madad",
    "bhookh": "bhookh",
    "theek": "theek",
}


def wait_ready(timeout: float = 30) -> None:
    t0 = time.time()
    while not state.is_ready():
        if time.time() - t0 > timeout:
            raise TimeoutError("engine never became ready")
        time.sleep(0.05)


def take(word: str, seed: int) -> bytes:
    return synth.wav_bytes(synth.word(word, np.random.default_rng(seed)))


def upload(c: TestClient, pid: str, data: bytes) -> dict:
    r = c.post(f"/api/phrases/{pid}/samples", files={"audio": ("a.wav", data, "audio/wav")})
    assert r.status_code == 200, r.text
    return r.json()


def enrol(c: TestClient, pids: list[str], takes: int = 3) -> None:
    for pid in pids:
        for k in range(takes):
            body = upload(c, pid, take(WORD_FOR[pid], 1000 * (list(WORD_FOR).index(pid) + 1) + k))
            assert body["ok"], (pid, body)


def setup_profile(c: TestClient, pids: list[str] | None = None) -> None:
    assert c.post("/api/profile", json={"speaker_name": "Asha", "caregiver_name": "Ravi"}).status_code == 200
    enrol(c, pids or ["sys-haan", "sys-nahi", "paani", "dard", "bathroom", "madad"])
