"""Build a SYNTHETIC stand-in demo profile in backend/seed/ with a local Hindi TTS voice (piper).

It is a placeholder until the real demo voice is recorded in the app and exported with
`python -m app.export_seed`. Everything it writes is marked "synthetic": true in seed.json and is never
used for any reported result.

Each phrase gets 3 enrol takes + 1 held-out take, spoken slowly with varied timing and a muffled tone (a
rough imitation of slurred speech). Needs `piper` on PATH and a voice in models/piper/.

    python scripts/make_synthetic_seed.py
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "eval"))
from tts_speaker import available, slur, speak, write_wav  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "backend" / "seed"
VOICE = "hi_IN-pratham-medium"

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


def main() -> int:
    if not available(VOICE):
        print(
            "needs `piper` on PATH and models/piper/hi_IN-pratham-medium.onnx",
            file=sys.stderr,
        )
        return 1
    if (SEED / "seed.json").exists() and not json.loads(
        (SEED / "seed.json").read_text()
    ).get("synthetic"):
        print(
            "backend/seed holds a real recorded profile; not overwriting it",
            file=sys.stderr,
        )
        return 1
    shutil.rmtree(SEED, ignore_errors=True)
    (SEED / "samples").mkdir(parents=True)
    (SEED / "demo").mkdir()
    phrases = []
    clips = {}
    for pid, text in SPOKEN.items():
        files = []
        for k, (ls, ns, nw) in enumerate(TAKES):
            wav = slur(speak(text, VOICE, ls, ns, nw), k)
            if k < 3:
                rel = f"samples/{pid}-{k + 1}.wav"
                files.append(rel)
            else:
                rel = f"demo/{pid}.wav"
                clips[pid] = rel
            write_wav(SEED / rel, wav)
        phrases.append({"id": pid, "samples": files})
    # a phrase that was never taught: the demo shows it is refused, not guessed
    write_wav(
        SEED / "demo/unknown.wav", slur(speak("खिड़की खोल दो", VOICE, 1.6, 0.75, 0.9), 3)
    )
    demo = [
        {
            "id": pid,
            "label_hi": DEMO_LABELS[pid][0],
            "label": DEMO_LABELS[pid][1],
            "file": clips[pid],
            "expect": pid,
            "answer": "haan",
        }
        for pid in HELD_OUT
    ]
    demo.append(
        {
            "id": "paani-nahi",
            "label_hi": 'पानी चाहिए → फिर "नहीं"',
            "label": 'paani chahiye, then "nahi"',
            "file": clips["paani"],
            "expect": "paani",
            "answer": "nahi",
        }
    )
    demo.append(
        {
            "id": "dard-galat",
            "label_hi": 'दर्द → "हाँ" → "ग़लत था"',
            "label": 'dard, "haan", then "galat tha"',
            "file": clips["dard"],
            "expect": "dard",
            "answer": "haan",
            "then": "galat",
        }
    )
    demo.append(
        {
            "id": "unknown",
            "label_hi": "बिना सिखाया वाक्य",
            "label": "a phrase never taught",
            "file": "demo/unknown.wav",
            "expect": None,
            "answer": "haan",
        }
    )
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
    (SEED / "seed.json").write_text(
        json.dumps(seed, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    print(
        f"wrote {sum(len(p['samples']) for p in phrases)} samples and {len(demo)} demo clips to {SEED}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
