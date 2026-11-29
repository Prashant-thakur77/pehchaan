from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app import export_seed
from tests.helpers import setup_profile, take


def test_record_demo_and_eval_clips_then_export_seed(client: TestClient, tmp_path: Path) -> None:
    setup_profile(client)
    for label, word in (("paani", "paani"), ("dard", "dard"), ("sys-haan", "haan"), ("sys-nahi", "nahi")):
        r = client.post(
            "/api/recordings",
            files={"audio": ("a.wav", take(word, 77), "audio/wav")},
            data={"kind": "demo", "label": label},
        )
        assert r.json()["ok"], r.text
    for k in range(2):
        r = client.post(
            "/api/recordings",
            files={"audio": ("a.wav", take("paani", 80 + k), "audio/wav")},
            data={"kind": "eval", "label": "paani", "speaker": "prashant", "session": 2},
        )
        assert r.json()["count"] == k + 1
    listing = client.get("/api/recordings").json()
    assert set(listing["demo"]) == {"paani", "dard", "sys-haan", "sys-nahi"}
    assert listing["eval"] == {"prashant/session2/paani": 2}
    assert (
        client.post(
            "/api/recordings",
            files={"audio": ("a.wav", take("paani", 1), "audio/wav")},
            data={"kind": "eval", "label": "../x"},
        ).status_code
        == 400
    )

    out = tmp_path / "seed"
    info = export_seed.export(out)
    seed = json.loads((out / "seed.json").read_text())
    assert seed["synthetic"] is False
    assert info["samples"] == 6 * 3
    ids = [c["id"] for c in seed["demo_clips"]]
    assert ids[:2] == ["paani", "dard"] and "paani-nahi" in ids
    assert seed["haan_clip"] and seed["nahi_clip"]
    assert all((out / c["file"]).exists() for c in seed["demo_clips"])
