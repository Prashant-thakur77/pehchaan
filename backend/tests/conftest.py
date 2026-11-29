"""Test setup: fast MFCC features, a temporary data dir per test session, no models needed."""

from __future__ import annotations

import os
import tempfile

os.environ.setdefault("FEATURES", "mfcc")
os.environ.setdefault("AUGMENT", "0")
os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="pehchaan-test-")


from collections.abc import Iterator  # noqa: E402
from pathlib import Path  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import reload_settings  # noqa: E402
from tests.helpers import wait_ready  # noqa: E402


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setenv("DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("SEED_DIR", str(tmp_path / "no-seed"))
    monkeypatch.setenv("FEATURES", "mfcc")
    monkeypatch.setenv("AUGMENT", "0")
    monkeypatch.setenv("ESCALATE_S", "1")
    reload_settings()
    from app.main import app

    with TestClient(app) as c:
        wait_ready()
        yield c
    reload_settings()
