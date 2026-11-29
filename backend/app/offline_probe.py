"""Run inside the container: checks health and one demo match over localhost. Prints OFFLINE_OK."""

from __future__ import annotations

import json
import logging
import sys
import time
import urllib.request
import uuid

from .config import settings

log = logging.getLogger("pehchaan.probe")


def _get(path: str) -> object:
    with urllib.request.urlopen(f"http://localhost:{settings.port}{path}", timeout=10) as r:
        return json.loads(r.read())


def _post_wav(path: str, data: bytes) -> object:
    boundary = uuid.uuid4().hex
    body = (
        (
            f'--{boundary}\r\nContent-Disposition: form-data; name="audio"; filename="a.wav"\r\n'
            "Content-Type: audio/wav\r\n\r\n"
        ).encode()
        + data
        + f"\r\n--{boundary}--\r\n".encode()
    )
    req = urllib.request.Request(
        f"http://localhost:{settings.port}{path}",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    for _ in range(90):
        try:
            h = _get("/api/health")
            if isinstance(h, dict) and h.get("ready"):
                break
        except OSError:
            pass
        time.sleep(2)
    else:
        log.info("health never ready")
        return 1
    log.info("health: %s", h)
    try:
        demo = _get("/api/samples/demo")
    except OSError:
        demo = None
    if isinstance(demo, dict) and demo.get("clips"):
        clip = demo["clips"][0]
        with urllib.request.urlopen(f"http://localhost:{settings.port}{clip['url']}", timeout=10) as r:
            wav = r.read()
        res = _post_wav("/api/match", wav)
        log.info(
            "demo match: %s", {k: res.get(k) for k in ("outcome", "margin")} if isinstance(res, dict) else res
        )
        if not isinstance(res, dict) or "outcome" not in res:
            return 1
    else:
        log.info("no demo clips yet; health only")
    log.info("OFFLINE_OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
