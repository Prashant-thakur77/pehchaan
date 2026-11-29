"""WS /ws/caregiver?since=<alert_id>: replay newer alerts, then push alert / update / escalate."""

from __future__ import annotations

import asyncio
import contextlib

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .. import alerts

router = APIRouter()

PING_S = 20


@router.websocket("/ws/caregiver")
async def caregiver(ws: WebSocket, since: int = 0) -> None:
    await ws.accept()
    q = alerts.hub.subscribe()  # subscribe before replay so nothing falls in the gap
    try:
        sent = since
        for msg in await asyncio.to_thread(alerts.since, since):
            await ws.send_json(msg)
            sent = max(sent, msg["id"])
        receiver = asyncio.create_task(_drain(ws))
        while not receiver.done():
            try:
                msg = await asyncio.wait_for(q.get(), timeout=PING_S)
            except TimeoutError:
                await ws.send_json({"type": "ping"})
                continue
            if msg["type"] == "alert" and msg["id"] <= sent:
                continue  # already replayed
            await ws.send_json(msg)
        receiver.cancel()
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        alerts.hub.unsubscribe(q)
        with contextlib.suppress(Exception):
            await ws.close()


async def _drain(ws: WebSocket) -> None:
    """Read (and ignore) client messages so a closed socket is noticed."""
    with contextlib.suppress(WebSocketDisconnect, RuntimeError):
        while True:
            await ws.receive_text()
