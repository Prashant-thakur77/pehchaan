from __future__ import annotations

import io
import json
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import reload_settings
from tests.helpers import setup_profile, wait_ready


def _counts(client: TestClient) -> dict[str, tuple[str, int, bool]]:
    return {p["id"]: (p["text"], p["samples"], p["urgent"]) for p in client.get("/api/phrases").json()}


def test_export_then_import_into_a_fresh_data_dir(
    client: TestClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    setup_profile(client)
    client.patch("/api/phrases/beta", json={"text": "Ravi ko bulao"})
    client.patch("/api/settings", json={"caution": "savdhan"})
    before = _counts(client)
    r = client.get("/api/export")
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    z = zipfile.ZipFile(io.BytesIO(r.content))
    manifest = json.loads(z.read("manifest.json"))
    assert manifest["format"] == "pehchaan-profile/1"
    assert len([n for n in z.namelist() if n.startswith("samples/")]) == sum(n for _, n, _ in before.values())

    # a brand-new, empty data dir
    monkeypatch.setenv("DATA_DIR", str(tmp_path / "fresh"))
    reload_settings()
    from app import lifecycle

    lifecycle.boot(background=False)
    wait_ready()
    assert client.get("/api/profile").status_code == 404
    imp = client.post("/api/import", files={"file": ("p.zip", r.content, "application/zip")})
    assert imp.status_code == 200, imp.text
    assert imp.json()["samples"] == sum(n for _, n, _ in before.values())
    assert _counts(client) == before
    assert client.get("/api/settings").json()["caution"] == "savdhan"
    # and the engine works on the imported voice
    from tests.helpers import take

    m = client.post("/api/match", files={"audio": ("a.wav", take("paani", 4242), "audio/wav")}).json()
    assert m["candidates"][0]["id"] == "paani"


def test_import_rejects_bad_files(client: TestClient) -> None:
    assert client.post("/api/import", files={"file": ("x.zip", b"nope", "application/zip")}).status_code == 400
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("manifest.json", json.dumps({"format": "other"}))
    r = client.post("/api/import", files={"file": ("x.zip", buf.getvalue(), "application/zip")})
    assert r.status_code == 400 and r.json()["error"] == "bad_import"


def test_confirmed_use_adds_a_template_up_to_six(client: TestClient) -> None:
    from tests.helpers import take

    setup_profile(client)
    for k in range(5):
        uid = client.post("/api/match", files={"audio": ("a.wav", take("paani", 500 + k), "audio/wav")}).json()[
            "utterance_id"
        ]
        tok = client.post(
            "/api/confirm",
            files={"audio": ("a.wav", take("haan", 600 + k), "audio/wav")},
            data={"utterance_id": uid, "phrase_id": "paani"},
        ).json()["token"]
        r = client.post("/api/events", json={"phrase_id": "paani", "utterance_id": uid, "confirm_token": tok})
        assert r.json()["learned"] is True
    p = next(p for p in client.get("/api/phrases").json() if p["id"] == "paani")
    assert p["samples"] == 6 and p["confirmed"] == 3
    kinds = [s["source"] for s in client.get("/api/phrases/paani/samples").json()]
    assert kinds.count("enrol") == 3


def test_demo_source_never_adapts(client: TestClient) -> None:
    from tests.helpers import take

    setup_profile(client)
    uid = client.post("/api/match", files={"audio": ("a.wav", take("paani", 700), "audio/wav")}).json()["utterance_id"]
    tok = client.post(
        "/api/confirm",
        files={"audio": ("a.wav", take("haan", 701), "audio/wav")},
        data={"utterance_id": uid, "phrase_id": "paani"},
    ).json()["token"]
    r = client.post(
        "/api/events", json={"phrase_id": "paani", "utterance_id": uid, "source": "demo", "confirm_token": tok}
    )
    assert r.json()["learned"] is False
