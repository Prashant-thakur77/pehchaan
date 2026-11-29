from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


def test_health_ok() -> None:
    with TestClient(app) as client:
        r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert set(body) >= {"ok", "ready", "features", "compare_asr", "version"}


def test_unknown_path_serves_index(tmp_path: Path) -> None:
    old = settings.static_dir
    (tmp_path / "index.html").write_text("<!doctype html><title>Pehchaan</title>")
    settings.static_dir = tmp_path
    try:
        with TestClient(app) as client:
            r = client.get("/caregiver/some/deep/link")
            head = client.head("/")
            api = client.get("/api/does-not-exist")
    finally:
        settings.static_dir = old
    assert r.status_code == 200 and head.status_code == 200
    assert "Pehchaan" in r.text
    assert api.status_code == 404
    assert set(api.json()) >= {"error", "message_hi", "message_en"}
