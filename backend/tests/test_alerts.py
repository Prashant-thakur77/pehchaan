from __future__ import annotations

import threading
import time

import pytest
from fastapi.testclient import TestClient

from app import alerts, db
from tests.helpers import setup_profile, take


def _urgent_event(client: TestClient) -> tuple[str, int]:
    uid = client.post("/api/match", files={"audio": ("a.wav", take("dard", 91), "audio/wav")}).json()["utterance_id"]
    tok = client.post(
        "/api/confirm",
        files={"audio": ("a.wav", take("haan", 92), "audio/wav")},
        data={"utterance_id": uid, "phrase_id": "dard"},
    ).json()["token"]
    r = client.post("/api/events", json={"phrase_id": "dard", "utterance_id": uid, "confirm_token": tok}).json()
    return r["id"], r["alert_id"]


def test_first_ack_wins_under_concurrent_acks(client: TestClient) -> None:
    setup_profile(client)
    _, aid = _urgent_event(client)
    results: list[dict] = []
    barrier = threading.Barrier(2)

    def ack(by: str) -> None:
        barrier.wait()
        results.append(client.post(f"/api/alerts/{aid}/ack", json={"by": by}).json())

    threads = [threading.Thread(target=ack, args=(n,)) for n in ("tab-a", "tab-b")]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(r["first"] for r in results) == [False, True]
    assert {r["acked_by"] for r in results} == {next(r for r in results if r["first"])["acked_by"]}


def test_escalation_fires_once(client: TestClient) -> None:
    setup_profile(client)
    pushed: list[dict] = []
    real = alerts.hub.publish
    alerts.hub.publish = lambda m: pushed.append(m)  # type: ignore[method-assign]
    try:
        _, aid = _urgent_event(client)
        time.sleep(2.0)  # ESCALATE_S=1 in the test fixture
        alerts._escalate(aid)  # a second attempt must not escalate again
    finally:
        alerts.hub.publish = real  # type: ignore[method-assign]
    kinds = [m["type"] for m in pushed if m["id"] == aid]
    assert kinds.count("escalate") == 1
    assert db.get_alert(aid)["escalated"] is True


def test_acked_alert_never_escalates(client: TestClient) -> None:
    setup_profile(client)
    _, aid = _urgent_event(client)
    client.post(f"/api/alerts/{aid}/ack", json={"by": "ravi"})
    time.sleep(1.5)
    assert db.get_alert(aid)["escalated"] is False


def test_replay_since_returns_only_newer(client: TestClient) -> None:
    client.post("/api/profile", json={"speaker_name": "Asha"})
    ids = [client.post("/api/events/help").json()["alert_id"] for _ in range(3)]
    newer = [m["id"] for m in alerts.since(ids[0])]
    assert newer == ids[1:]
    with client.websocket_connect(f"/ws/caregiver?since={ids[1]}") as ws:
        msg = ws.receive_json()
        assert msg["type"] == "alert" and msg["id"] == ids[2]


def test_alert_is_stored_before_it_is_pushed(client: TestClient) -> None:
    client.post("/api/profile", json={"speaker_name": "Asha"})
    seen: list[bool] = []
    real = alerts.hub.publish

    def check(m: dict) -> None:
        seen.append(db.get_alert(m["id"]) is not None)

    alerts.hub.publish = check  # type: ignore[method-assign]
    try:
        client.post("/api/events/help")
    finally:
        alerts.hub.publish = real  # type: ignore[method-assign]
    assert seen == [True]


def test_ws_pushes_new_alerts_live(client: TestClient) -> None:
    client.post("/api/profile", json={"speaker_name": "Asha"})
    with client.websocket_connect("/ws/caregiver?since=0") as ws:
        aid = client.post("/api/events/help").json()["alert_id"]
        msg = ws.receive_json()
        assert msg["type"] == "alert" and msg["id"] == aid and msg["urgent"] is False


def test_retract_updates_the_alert_and_the_log(client: TestClient) -> None:
    setup_profile(client)
    eid, aid = _urgent_event(client)
    with client.websocket_connect(f"/ws/caregiver?since={aid}") as ws:
        assert client.post(f"/api/events/{eid}/retract").json()["ok"]
        msg = ws.receive_json()
    assert msg["type"] == "update" and msg["state"] == "retracted"
    assert db.get_event(eid)["state"] == "retracted"
    today = client.get("/api/events?today=1").json()
    assert today["digest"] == []  # retracted events are not counted
    time.sleep(1.5)
    assert db.get_alert(aid)["escalated"] is False  # a retracted alert never escalates


def test_ack_unknown_alert_is_404(client: TestClient) -> None:
    assert client.post("/api/alerts/999/ack", json={}).status_code == 404


@pytest.fixture(autouse=True)
def _no_leftover_timers() -> None:
    yield
    alerts.cancel_all()
