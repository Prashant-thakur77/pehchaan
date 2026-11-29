"""One named test per safety rule (PLAN §8). Some repeat checks made elsewhere, on purpose: this file is
the audit list. The voice-loop side of rules 1 and 2 is in frontend/src/talk/machine.test.ts."""

from __future__ import annotations

import sqlite3

from fastapi.testclient import TestClient

from app import alerts, db
from app.config import settings
from tests import synth
from tests.helpers import setup_profile, take


def _wav(name: str, seed: int) -> dict:
    return {"audio": ("a.wav", take(name, seed), "audio/wav")}


def _match_and_confirm(client: TestClient, phrase: str, answer_word: str, seed: int) -> tuple[str, dict]:
    uid = client.post("/api/match", files=_wav(phrase, seed)).json()["utterance_id"]
    c = client.post("/api/confirm", files=_wav(answer_word, seed + 1), data={"utterance_id": uid, "phrase_id": phrase})
    return uid, c.json()


def test_rule1_no_event_or_alert_without_the_users_own_haan(client: TestClient) -> None:
    setup_profile(client)
    before = len(db.alerts_after(0))
    uid, nahi = _match_and_confirm(client, "dard", "nahi", 300)
    assert nahi["answer"] == "nahi" and "token" not in nahi
    for token in (None, "", "forged-token"):
        r = client.post("/api/events", json={"phrase_id": "dard", "utterance_id": uid, "confirm_token": token})
        assert r.status_code == 403
    assert len(db.alerts_after(0)) == before
    with db.connect() as c:
        assert c.execute("SELECT COUNT(*) FROM events WHERE kind='said'").fetchone()[0] == 0


def test_rule1_a_haan_token_works_once_and_only_for_its_phrase(client: TestClient) -> None:
    setup_profile(client)
    uid, haan = _match_and_confirm(client, "dard", "haan", 310)
    assert haan["answer"] == "haan"
    wrong = client.post("/api/events", json={"phrase_id": "paani", "utterance_id": uid, "confirm_token": haan["token"]})
    assert wrong.status_code == 403  # bound to dard, and now spent
    uid2, haan2 = _match_and_confirm(client, "dard", "haan", 320)
    ok = client.post("/api/events", json={"phrase_id": "dard", "utterance_id": uid2, "confirm_token": haan2["token"]})
    again = client.post(
        "/api/events", json={"phrase_id": "dard", "utterance_id": uid2, "confirm_token": haan2["token"]}
    )
    assert ok.status_code == 200 and again.status_code == 403


def test_rule1_confirm_never_hears_a_phrase_or_noise_as_haan(client: TestClient) -> None:
    setup_profile(client)
    for clip in (
        take("paani", 330),
        take("madad", 331),
        synth.wav_bytes(synth.noise(1.5, 0.05)),
        synth.wav_bytes(synth.silence(1.0)),
    ):
        r = client.post("/api/confirm", files={"audio": ("a.wav", clip, "audio/wav")}).json()
        assert r["answer"] != "haan" and "token" not in r


def test_rule3_every_attempt_is_logged_before_the_answer_and_without_audio(client: TestClient) -> None:
    setup_profile(client)
    for word, seed in (("paani", 340), ("dard", 341)):
        r = client.post("/api/match", files=_wav(word, seed)).json()
        with db.connect() as c:
            row = c.execute("SELECT * FROM events WHERE utterance_id=?", (r["utterance_id"],)).fetchone()
        assert row is not None and row["kind"] == "attempt" and row["outcome"] == r["outcome"]
    cols = {r[1] for r in sqlite3.connect(settings.db_path).execute("PRAGMA table_info(events)")}
    assert not cols & {"audio", "wav", "path", "blob"}
    # too-short sounds are logged too, before they are refused
    client.post("/api/match", files={"audio": ("a.wav", synth.wav_bytes(synth.silence(1.0)), "audio/wav")})
    with db.connect() as c:
        assert c.execute("SELECT COUNT(*) FROM events WHERE kind='attempt' AND source='too_short'").fetchone()[0] == 1


def test_rule4_urgent_alert_is_stored_before_it_is_pushed_and_replayed(client: TestClient) -> None:
    setup_profile(client)
    stored_when_pushed: list[bool] = []
    real = alerts.hub.publish
    alerts.hub.publish = lambda m: stored_when_pushed.append(db.get_alert(m["id"]) is not None)  # type: ignore[method-assign]
    try:
        uid, haan = _match_and_confirm(client, "dard", "haan", 350)
        aid = client.post(
            "/api/events", json={"phrase_id": "dard", "utterance_id": uid, "confirm_token": haan["token"]}
        ).json()["alert_id"]
    finally:
        alerts.hub.publish = real  # type: ignore[method-assign]
    assert stored_when_pushed and all(stored_when_pushed)
    assert [m["id"] for m in alerts.since(aid - 1)] == [aid]
    alerts.cancel_all()


def test_rule5_retract_updates_the_log_and_the_alert(client: TestClient) -> None:
    setup_profile(client)
    uid, haan = _match_and_confirm(client, "dard", "haan", 360)
    ev = client.post(
        "/api/events", json={"phrase_id": "dard", "utterance_id": uid, "confirm_token": haan["token"]}
    ).json()
    with client.websocket_connect(f"/ws/caregiver?since={ev['alert_id']}") as ws:
        client.post(f"/api/events/{ev['id']}/retract")
        pushed = ws.receive_json()
    assert pushed["state"] == "retracted" and pushed["id"] == ev["alert_id"]
    assert db.get_event(ev["id"])["state"] == "retracted"
    assert db.get_alert(ev["alert_id"])["state"] == "retracted"
    alerts.cancel_all()


def test_rule6_silence_and_noise_are_refused(client: TestClient) -> None:
    setup_profile(client)
    clips = [synth.silence(s) for s in (0.5, 1.0, 2.0)] + [
        synth.noise(1.5, lvl, seed=k) for k, lvl in enumerate((0.003, 0.01, 0.03))
    ]
    for x in clips:
        r = client.post("/api/match", files={"audio": ("a.wav", synth.wav_bytes(x), "audio/wav")}).json()
        assert r["outcome"] == "reject", r


def test_rule7_recordings_live_only_in_the_data_dir(client: TestClient) -> None:
    setup_profile(client, ["paani", "dard"])
    for s in db.list_samples():
        assert (settings.data_dir / s["path"]).resolve().is_relative_to(settings.data_dir.resolve())
    client.post("/api/match", files=_wav("paani", 370))
    assert all(p.resolve().is_relative_to(settings.data_dir.resolve()) for p in settings.data_dir.rglob("*.wav"))
