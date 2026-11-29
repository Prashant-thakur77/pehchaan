"""Measure /api/match on a running server: 50 requests with real clips, p50 / p95 round trip and the
server's own feature and DTW times, against the targets in PLAN §5.10.

    docker compose up -d && python eval/latency.py            (BASE_URL defaults to http://localhost:3000)
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any

import common

TARGETS = {"features_ms": {"wavlm": 400, "mfcc": 30}, "dtw_ms": 150, "total_ms": 700}


def post_wav(base: str, data: bytes) -> dict[str, Any]:
    b = uuid.uuid4().hex
    body = (
        (
            f'--{b}\r\nContent-Disposition: form-data; name="audio"; filename="a.wav"\r\n'
            "Content-Type: audio/wav\r\n\r\n"
        ).encode()
        + data
        + f"\r\n--{b}--\r\n".encode()
    )
    req = urllib.request.Request(
        f"{base}/api/match",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={b}"},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        out: dict[str, Any] = json.loads(r.read())
        return out


def q(xs: list[float], p: float) -> float:
    s = sorted(xs)
    return round(s[min(len(s) - 1, int(round(p * (len(s) - 1))))], 1)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:3000")
    ap.add_argument("-n", type=int, default=50)
    a = ap.parse_args()
    health = json.loads(
        urllib.request.urlopen(f"{a.base}/api/health", timeout=5).read()
    )
    seed = common.ROOT / "backend" / "seed" / "demo"
    clips = sorted(seed.glob("*.wav")) or sorted(
        Path(common.PRIVATE).rglob("session2/*/*.wav")
    )
    if not clips:
        print("no clips to send", file=sys.stderr)
        return 1
    rt, feat, dtw, total = [], [], [], []
    for i in range(a.n):
        data = clips[i % len(clips)].read_bytes()
        t0 = time.perf_counter()
        r = post_wav(a.base, data)
        rt.append(1000 * (time.perf_counter() - t0))
        t = r.get("timing") or {}
        if t:
            feat.append(t["features_ms"])
            dtw.append(t["dtw_ms"])
            total.append(t["total_ms"])
    kind = health["features"]
    out = {
        "features": kind,
        "n": a.n,
        "clips": "bundled demo clips (backend/seed/demo)"
        if seed.exists()
        else "session-2 clips",
        "round_trip_ms": {"p50": q(rt, 0.5), "p95": q(rt, 0.95)},
        "features_ms": {"p50": q(feat, 0.5), "p95": q(feat, 0.95)},
        "dtw_ms": {"p50": q(dtw, 0.5), "p95": q(dtw, 0.95)},
        "server_total_ms": {"p50": q(total, 0.5), "p95": q(total, 0.95)},
        "targets": {
            "features_ms": TARGETS["features_ms"][kind],
            "dtw_ms": TARGETS["dtw_ms"],
            "total_ms": TARGETS["total_ms"],
        },
        "machine": f"{common.os.cpu_count()} CPU threads (this laptop)",
        "mean_round_trip_ms": round(statistics.mean(rt), 1),
    }
    out["meets_targets"] = (
        out["features_ms"]["p95"] <= out["targets"]["features_ms"]
        and out["dtw_ms"]["p95"] <= out["targets"]["dtw_ms"]
        and out["round_trip_ms"]["p95"] <= out["targets"]["total_ms"]
    )
    print(
        json.dumps(
            {
                k: out[k]
                for k in (
                    "features",
                    "round_trip_ms",
                    "features_ms",
                    "dtw_ms",
                    "meets_targets",
                )
            }
        )
    )
    common.update_results("latency", out, "latency.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
