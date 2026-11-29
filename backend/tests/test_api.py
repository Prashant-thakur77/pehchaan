from __future__ import annotations

from fastapi.testclient import TestClient

from tests.helpers import setup_profile, take, upload


def wav(name: str, seed: int) -> dict:
    return {"audio": ("a.wav", take(name, seed), "audio/wav")}


def test_profile_and_starter_phrases(client: TestClient) -> None:
    assert client.get("/api/profile").status_code == 404
    assert client.post("/api/profile", json={"speaker_name": "Asha", "caregiver_name": "Ravi"}).json()["ok"]
    assert client.get("/api/profile").json() == {"speaker_name": "Asha", "caregiver_name": "Ravi"}
    phrases = client.get("/api/phrases").json()
    ids = [p["id"] for p in phrases]
    assert {"sys-haan", "sys-nahi", "sys-galat", "paani", "dard", "theek"} <= set(ids)
    assert ids[:3] == ["sys-haan", "sys-nahi", "sys-galat"]
    dard = next(p for p in phrases if p["id"] == "dard")
    assert dard["urgent"] is True and dard["sentence_hi"] == "मुझे दर्द हो रहा है"
    assert set(dard) >= {
        "id",
        "text",
        "sentence",
        "sentence_hi",
        "urgent",
        "kind",
        "is_system",
        "samples",
        "self_recognition",
    }


def test_full_flow_match_confirm_event(client: TestClient) -> None:
    setup_profile(client)
    r = client.post("/api/match", files=wav("dard", 77))
    assert r.status_code == 200, r.text
    m = r.json()
    assert set(m) >= {"outcome", "candidates", "utterance_id", "margin", "cutoff", "timing"}
    assert m["outcome"] == "confident"
    top = m["candidates"][0]
    assert top["id"] == "dard"
    assert set(top) == {"id", "text", "sentence", "sentence_hi", "urgent", "kind", "score", "pct"}
    assert all(c["id"] not in ("sys-haan", "sys-nahi") for c in m["candidates"])
    assert set(m["timing"]) >= {"features_ms", "dtw_ms"}

    uid = m["utterance_id"]
    # no haan, no event
    no = client.post("/api/events", json={"phrase_id": "dard", "utterance_id": uid, "source": "voice"})
    assert no.status_code == 403 and no.json()["error"] == "needs_haan"

    c = client.post("/api/confirm", files=wav("haan", 55), data={"utterance_id": uid, "phrase_id": "dard"})
    assert c.json()["answer"] == "haan" and c.json()["token"]
    ev = client.post(
        "/api/events",
        json={
            "phrase_id": "dard",
            "utterance_id": uid,
            "source": "voice",
            "confirm_token": c.json()["token"],
        },
    )
    assert ev.status_code == 200, ev.text
    body = ev.json()
    assert body["urgent"] is True and body["alert_id"] and body["learned"] is True
    # the token is single use
    again = client.post(
        "/api/events",
        json={
            "phrase_id": "dard",
            "utterance_id": uid,
            "source": "voice",
            "confirm_token": c.json()["token"],
        },
    )
    assert again.status_code == 403
    # the confirmed clip became a new template
    dard = next(p for p in client.get("/api/phrases").json() if p["id"] == "dard")
    assert dard["samples"] == 4 and dard["confirmed"] == 1

    today = client.get("/api/events?today=1").json()
    assert today["digest"][0] == {"phrase_id": "dard", "text": "dard ho raha hai", "count": 1}
    assert today["attempts"].get("confident") == 1


def test_nahi_gives_no_token(client: TestClient) -> None:
    setup_profile(client)
    uid = client.post("/api/match", files=wav("paani", 78)).json()["utterance_id"]
    c = client.post("/api/confirm", files=wav("nahi", 56), data={"utterance_id": uid, "phrase_id": "paani"})
    assert c.json() == {"answer": "nahi"}


def test_token_is_bound_to_its_phrase(client: TestClient) -> None:
    setup_profile(client)
    uid = client.post("/api/match", files=wav("paani", 79)).json()["utterance_id"]
    tok = client.post("/api/confirm", files=wav("haan", 57), data={"utterance_id": uid, "phrase_id": "paani"}).json()[
        "token"
    ]
    wrong = client.post("/api/events", json={"phrase_id": "dard", "utterance_id": uid, "confirm_token": tok})
    assert wrong.status_code == 403


def test_bad_wav_is_400_with_both_languages(client: TestClient) -> None:
    setup_profile(client, ["paani", "dard"])
    r = client.post("/api/match", files={"audio": ("a.wav", b"garbage", "audio/wav")})
    assert r.status_code == 400
    assert set(r.json()) >= {"error", "message_hi", "message_en"}
    assert r.json()["error"] == "bad_audio"


def test_deleting_a_system_phrase_is_refused(client: TestClient) -> None:
    client.post("/api/profile", json={"speaker_name": "Asha"})
    r = client.delete("/api/phrases/sys-haan")
    assert r.status_code == 409 and r.json()["error"] == "system_phrase"
    assert client.delete("/api/phrases/tv").status_code == 200


def test_selftest_returns_a_percentage(client: TestClient) -> None:
    setup_profile(client)
    r = client.post("/api/phrases/paani/selftest").json()
    assert 0 <= r["self_recognition"] <= 100
    assert isinstance(r["nearest_confusions"], list)


def test_quality_reason_is_returned_not_stored(client: TestClient) -> None:
    from tests import synth

    client.post("/api/profile", json={"speaker_name": "Asha"})
    body = upload(client, "paani", synth.wav_bytes(synth.silence(1.0)))
    assert body == {"ok": False, "reason": "too_short", "count": 0}


def test_teach_more_when_too_few_phrases(client: TestClient) -> None:
    setup_profile(client, ["paani"])
    r = client.post("/api/match", files=wav("paani", 80))
    assert r.status_code == 409 and r.json()["error"] == "teach_more"


def test_confirm_needs_haan_and_nahi(client: TestClient) -> None:
    setup_profile(client, ["paani", "dard"])
    r = client.post("/api/confirm", files=wav("haan", 81))
    assert r.status_code == 409 and r.json()["error"] == "confirm_not_ready"


def test_engine_view_shape(client: TestClient) -> None:
    setup_profile(client)
    uid = client.post("/api/match", files=wav("madad", 82)).json()["utterance_id"]
    v = client.get(f"/api/match/{uid}/engine").json()
    assert set(v) >= {"peaks", "frames", "align", "distances", "cutoff"}
    assert len(v["align"]) == 2
    assert set(v["align"][0]) >= {"phrase_id", "rows", "cols", "sim", "path", "frames_query", "frames_stored"}
    assert client.get("/api/match/doesnotexist/engine").status_code == 404
    assert client.get(f"/api/match/{uid}/asr").status_code == 404  # COMPARE_ASR off


def test_patch_and_create_phrase(client: TestClient) -> None:
    client.post("/api/profile", json={"speaker_name": "Asha"})
    assert client.patch("/api/phrases/beta", json={"text": "Ravi ko bulao", "urgent": False}).json()["ok"]
    beta = next(p for p in client.get("/api/phrases").json() if p["id"] == "beta")
    assert beta["text"] == "Ravi ko bulao" and beta["urgent"] is False
    pid = client.post(
        "/api/phrases", json={"text": "aa-uh", "sentence": "Mujhe paani chahiye", "kind": "sound"}
    ).json()["id"]
    new = next(p for p in client.get("/api/phrases").json() if p["id"] == pid)
    assert new["kind"] == "sound" and new["samples"] == 0


def test_settings_roundtrip(client: TestClient) -> None:
    assert client.get("/api/settings").json()["caution"] == "santulit"
    s = client.patch("/api/settings", json={"caution": "savdhan", "tts_rate": 0.9}).json()
    assert s["caution"] == "savdhan" and s["tts_rate"] == 0.9
    assert client.patch("/api/settings", json={"caution": "nope"}).status_code == 422


def test_attempt_logged_with_no_audio(client: TestClient) -> None:
    from app import db

    setup_profile(client)
    client.post("/api/match", files=wav("paani", 83))
    with db.connect() as c:
        rows = [dict(r) for r in c.execute("SELECT * FROM events WHERE kind='attempt'")]
    assert len(rows) == 1 and rows[0]["outcome"] in ("confident", "ambiguous", "reject")
    assert set(rows[0]) == {
        "id",
        "kind",
        "phrase_id",
        "outcome",
        "top1",
        "utterance_id",
        "source",
        "state",
        "at",
    }


def test_delete_profile_starts_over(client: TestClient) -> None:
    setup_profile(client, ["paani", "dard"])
    assert client.delete("/api/profile").json()["ok"]
    assert client.get("/api/profile").status_code == 404
    assert client.get("/api/phrases").json() == []


def test_server_voice_off_when_tts_is_browser(client: TestClient) -> None:
    from app.config import settings

    old, settings.tts = settings.tts, "browser"
    try:
        r = client.get("/api/tts", params={"text": "नमस्ते"})
    finally:
        settings.tts = old
    assert r.status_code == 404 and r.json()["error"] == "tts_off"


def test_server_voice_speaks_hindi_when_baked_in(client: TestClient) -> None:
    import pytest

    from app.config import settings
    from app.engine import tts

    old, settings.tts = settings.tts, "piper"
    try:
        if not tts.available():
            pytest.skip("no piper voice in MODEL_DIR (it is baked into the default image)")
        r = client.get("/api/tts", params={"text": "नमस्ते"})
    finally:
        settings.tts = old
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav" and r.content[:4] == b"RIFF"


def test_a_server_restart_mid_session_keeps_the_utterance(client: TestClient) -> None:
    from app import lifecycle

    setup_profile(client)
    uid = client.post("/api/match", files=wav("dard", 801)).json()["utterance_id"]
    lifecycle.load_engine()  # what a restart does: a fresh engine, memory empty, templates reloaded
    assert client.get(f"/api/match/{uid}/engine").status_code == 200  # read back from the temp WAV on disk
    c = client.post("/api/confirm", files=wav("haan", 802), data={"utterance_id": uid, "phrase_id": "dard"}).json()
    ev = client.post("/api/events", json={"phrase_id": "dard", "utterance_id": uid, "confirm_token": c["token"]})
    assert ev.status_code == 200 and ev.json()["learned"] is True


def test_corrupt_and_empty_uploads_get_both_languages(client: TestClient) -> None:
    setup_profile(client, ["paani", "dard"])
    for data in (b"", b"RIFF\x00\x00\x00\x00WAVEjunk", bytes(range(256)) * 10):
        for url in ("/api/match", "/api/confirm", "/api/phrases/paani/samples"):
            r = client.post(url, files={"audio": ("a.wav", data, "audio/wav")})
            assert r.status_code == 400, (url, r.text)
            assert r.json()["message_hi"] and r.json()["message_en"]


def test_events_today_and_last_week(client: TestClient) -> None:
    from app import db

    client.post("/api/profile", json={"speaker_name": "Asha"})
    client.post("/api/events/help")
    old = db.add_event("help", source="auto")
    with db.connect() as c:
        c.execute("UPDATE events SET at = at - 3 * 86400 WHERE id=?", (old,))
    assert len(client.get("/api/events?today=1").json()["events"]) == 1
    assert len(client.get("/api/events?today=0").json()["events"]) == 2


def test_phrase_icon_is_stored_and_editable(client: TestClient) -> None:
    client.post("/api/profile", json={"speaker_name": "Asha"})
    pid = client.post("/api/phrases", json={"text": "chai", "sentence": "Chai chahiye", "icon": "food"}).json()["id"]
    get = lambda: next(p for p in client.get("/api/phrases").json() if p["id"] == pid)  # noqa: E731
    assert get()["icon"] == "food"
    client.patch(f"/api/phrases/{pid}", json={"icon": "hot"})
    assert get()["icon"] == "hot"
    assert client.post("/api/phrases", json={"text": "x", "icon": "<script>"}).status_code == 422


def test_languages_and_a_tamil_profile(client: TestClient) -> None:
    langs = {x["code"]: x for x in client.get("/api/languages").json()}
    assert {"hi", "en", "bn", "mr", "te", "ta", "gu", "kn"} <= set(langs)
    assert langs["ta"]["bcp47"] == "ta-IN" and langs["ta"]["yes"]
    client.post("/api/profile", json={"speaker_name": "Meena", "language": "ta"})
    assert client.get("/api/settings").json()["language"] == "ta"
    paani = next(p for p in client.get("/api/phrases").json() if p["id"] == "paani")
    assert paani["sentence"] == "I need water" and paani["sentence_hi"] and paani["text"] != "paani chahiye"
    assert client.patch("/api/settings", json={"language": "xx"}).status_code == 422
    assert client.patch("/api/settings", json={"language": "bn"}).json()["language"] == "bn"
