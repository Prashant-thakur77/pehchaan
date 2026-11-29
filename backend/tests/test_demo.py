from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import reload_settings, settings
from tests.helpers import wait_ready

SEED = Path(__file__).resolve().parent.parent / "seed"


@pytest.fixture
def seeded(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    if not (SEED / "seed.json").exists():
        pytest.skip("no bundled seed")
    monkeypatch.setenv("SEED_DIR", str(SEED))
    reload_settings()
    return client


def test_demo_reset_loads_the_seed(seeded: TestClient) -> None:
    r = seeded.post("/api/demo/reset")
    assert r.status_code == 200, r.text
    assert r.json()["samples"] >= 6
    wait_ready()
    phrases = {p["id"]: p for p in seeded.get("/api/phrases").json()}
    assert phrases["sys-haan"]["samples"] == 3 and phrases["sys-nahi"]["samples"] == 3
    assert seeded.get("/api/profile").status_code == 200


def test_demo_clips_are_served_and_run_the_same_pipeline(seeded: TestClient) -> None:
    seeded.post("/api/demo/reset")
    wait_ready()
    demo = seeded.get("/api/samples/demo").json()
    assert demo["clips"] and demo["haan_url"] and demo["nahi_url"]
    clip = next(c for c in demo["clips"] if c["expect"])
    wav = seeded.get(clip["url"]).content
    m = seeded.post("/api/match", files={"audio": ("a.wav", wav, "audio/wav")}).json()
    assert m["outcome"] in ("confident", "ambiguous")
    assert m["candidates"][0]["id"] == clip["expect"]
    haan = seeded.get(demo["haan_url"]).content
    c = seeded.post(
        "/api/confirm",
        files={"audio": ("a.wav", haan, "audio/wav")},
        data={"utterance_id": m["utterance_id"], "phrase_id": clip["expect"]},
    ).json()
    assert c["answer"] == "haan"


def test_demo_audio_rejects_path_tricks(seeded: TestClient) -> None:
    assert seeded.get("/api/samples/demo/..%2F..%2Fapp%2Fmain.py/audio").status_code == 404
    assert seeded.get("/api/samples/demo/nope/audio").status_code == 404


def test_empty_db_loads_seed_on_start(seeded: TestClient) -> None:
    from app import db, lifecycle

    db.wipe()
    lifecycle.boot(background=False)
    assert db.get_profile() is not None
    assert len(db.list_samples()) > 0
    assert settings.seed_dir == SEED
