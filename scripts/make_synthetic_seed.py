"""Build a SYNTHETIC stand-in demo profile in backend/seed/ with a local Hindi TTS voice (piper).

It is a placeholder until the real demo voice is recorded in the app and exported with
`python -m app.export_seed`. Everything it writes is marked "synthetic": true in seed.json and is never
used for any reported result.

Each phrase gets 3 enrol takes + 1 held-out take, spoken slowly with varied timing and a muffled tone (a
rough imitation of slurred speech). Needs `piper` on PATH and a voice in models/piper/.

    python scripts/make_synthetic_seed.py
"""

from __future__ import annotations

import io
import json
import shutil
import subprocess
import sys
import wave
from math import gcd
from pathlib import Path

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "backend" / "seed"
VOICE = ROOT / "models" / "piper" / "hi_IN-pratham-medium.onnx"
SR = 16000

# phrase id -> what the synthetic speaker says
SPOKEN = {
    "sys-haan": "हाँ",
    "sys-nahi": "नहीं",
    "sys-galat": "ग़लत था",
    "paani": "पानी चाहिए",
    "dard": "दर्द हो रहा है",
    "bathroom": "बाथरूम जाना है",
    "madad": "मदद चाहिए",
    "bhookh": "भूख लगी है",
    "thand": "ठंड लग रही है",
    "karvat": "करवट बदलो",
    "beta": "बेटा को बुलाओ",
    "dawai": "दवाई का टाइम",
    "tv": "टीवी बंद करो",
    "theek": "ठीक हूँ",
}
HELD_OUT = ["paani", "dard", "bathroom", "madad", "beta", "theek"]
DEMO_LABELS = {
    "paani": ("पानी चाहिए", "paani chahiye"),
    "dard": ("दर्द हो रहा है (ज़रूरी)", "dard ho raha hai (urgent)"),
    "bathroom": ("बाथरूम जाना है (ज़रूरी)", "bathroom jaana hai (urgent)"),
    "madad": ("मदद चाहिए (ज़रूरी)", "madad chahiye (urgent)"),
    "beta": ("बेटा को बुलाओ (ज़रूरी)", "beta ko bulao (urgent)"),
    "theek": ("ठीक हूँ", "theek hoon"),
}
# (length_scale, noise_scale, noise_w) per take: slow, and different every time
TAKES = [(1.55, 0.70, 0.9), (1.75, 0.80, 1.0), (1.45, 0.75, 0.8), (1.65, 0.72, 0.95)]


def speak(text: str, length: float, noise: float, noise_w: float) -> np.ndarray:
    out = subprocess.run(
        ["piper", "-m", str(VOICE), "--output-raw", "--length-scale", str(length),
         "--noise-scale", str(noise), "--noise-w-scale", str(noise_w)],
        input=text.encode(), capture_output=True, check=True,
    ).stdout
    cfg = json.loads(VOICE.with_suffix(".onnx.json").read_text())
    sr = int(cfg["audio"]["sample_rate"])
    x = np.frombuffer(out, dtype="<i2").astype(np.float32) / 32768
    g = gcd(SR, sr)
    return resample_poly(x, SR // g, sr // g).astype(np.float32)


def slur(x: np.ndarray, k: int) -> np.ndarray:
    """Muffle (low-pass), a slow wobble in loudness, a little breath noise, quiet lead-in and tail."""
    sos = butter(4, 2600 + 300 * k, btype="low", fs=SR, output="sos")
    y = sosfilt(sos, x)
    t = np.arange(len(y)) / SR
    y = y * (1 - 0.25 * (0.5 + 0.5 * np.sin(2 * np.pi * (2.3 + 0.4 * k) * t)))
    rng = np.random.default_rng(100 + k)
    y = y + rng.normal(0, 0.004, size=y.shape)
    pad = lambda s: rng.normal(0, 0.002, size=int(s * SR))  # noqa: E731
    y = np.concatenate([pad(0.3), y, pad(0.4)])
    return (0.8 * y / (np.abs(y).max() + 1e-9)).astype(np.float32)


def write_wav(path: Path, x: np.ndarray) -> None:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    path.write_bytes(buf.getvalue())


def main() -> int:
    if shutil.which("piper") is None or not VOICE.exists():
        print("needs `piper` on PATH and models/piper/hi_IN-pratham-medium.onnx", file=sys.stderr)
        return 1
    if (SEED / "seed.json").exists() and not json.loads((SEED / "seed.json").read_text()).get("synthetic"):
        print("backend/seed holds a real recorded profile; not overwriting it", file=sys.stderr)
        return 1
    shutil.rmtree(SEED, ignore_errors=True)
    (SEED / "samples").mkdir(parents=True)
    (SEED / "demo").mkdir()
    phrases = []
    clips = {}
    for pid, text in SPOKEN.items():
        files = []
        for k, (ls, ns, nw) in enumerate(TAKES):
            wav = slur(speak(text, ls, ns, nw), k)
            if k < 3:
                rel = f"samples/{pid}-{k + 1}.wav"
                files.append(rel)
            else:
                rel = f"demo/{pid}.wav"
                clips[pid] = rel
            write_wav(SEED / rel, wav)
        phrases.append({"id": pid, "samples": files})
    # a phrase that was never taught: the demo shows it is refused, not guessed
    write_wav(SEED / "demo/unknown.wav", slur(speak("खिड़की खोल दो", 1.6, 0.75, 0.9), 3))
    demo = [
        {"id": pid, "label_hi": DEMO_LABELS[pid][0], "label": DEMO_LABELS[pid][1], "file": clips[pid], "expect": pid,
         "answer": "haan"}
        for pid in HELD_OUT
    ]
    demo.append({"id": "paani-nahi", "label_hi": "पानी चाहिए → फिर \"नहीं\"", "label": "paani chahiye, then \"nahi\"",
                 "file": clips["paani"], "expect": "paani", "answer": "nahi"})
    demo.append({"id": "dard-galat", "label_hi": "दर्द → \"हाँ\" → \"ग़लत था\"", "label": "dard, \"haan\", then \"galat tha\"",
                 "file": clips["dard"], "expect": "dard", "answer": "haan", "then": "galat"})
    demo.append({"id": "unknown", "label_hi": "बिना सिखाया वाक्य", "label": "a phrase never taught",
                 "file": "demo/unknown.wav", "expect": None, "answer": "haan"})
    seed = {
        "synthetic": True,
        "note": "SYNTHETIC stand-in made with a local TTS voice; replace by recording the demo voice in the app.",
        "profile": {"speaker_name": "डेमो (कृत्रिम आवाज़)", "caregiver_name": "Demo"},
        "phrases": phrases,
        "demo_clips": demo,
        "haan_clip": clips["sys-haan"],
        "nahi_clip": clips["sys-nahi"],
        "galat_clip": clips["sys-galat"],
    }
    (SEED / "seed.json").write_text(json.dumps(seed, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {sum(len(p['samples']) for p in phrases)} samples and {len(demo)} demo clips to {SEED}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
