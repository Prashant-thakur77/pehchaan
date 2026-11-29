"""SYNTHETIC evaluation speakers (stand-in until real sessions are recorded).

Writes eval/private/synth-<voice>/session1/<phrase>/{1,2,3}.wav and session2/<phrase>/{1,2}.wav plus
session2 clips of words that are never taught (for the reject test). Session 2 uses different speaking
settings and is made harder (uneven tempo, drawn-out sounds, heavier muffling, echo, noise), like a worse day. Speakers whose id starts with "synth-" are always reported as SYNTHETIC.

    python eval/make_synthetic_sessions.py
"""

from __future__ import annotations

import sys
import zlib
from pathlib import Path

from tts_speaker import available, dysarthric, slur, speak, write_wav

OUT = Path(__file__).resolve().parent / "private"

PHRASES = {
    "sys-haan": "हाँ",
    "sys-nahi": "नहीं",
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
EXTRA = {
    "khidki": "खिड़की",
    "chai": "चाय पीनी है",
    "kitaab": "किताब दो",
    "bahar": "बाहर चलो",
    "kal": "कल आना",
}

SPEAKERS = {
    "synth-pratham": ("hi_IN-pratham-medium", 2600.0),
    "synth-priyamvada": ("hi_IN-priyamvada-medium", 3000.0),
}
# (length_scale, noise_scale, noise_w): session 1 and a different-day session 2
SESSION1 = [(1.55, 0.70, 0.90), (1.75, 0.80, 1.00), (1.45, 0.75, 0.80)]
SESSION2 = [(1.85, 0.85, 1.10), (1.40, 0.65, 0.85)]
SEVERITY = 1.0


def main() -> int:
    for spk, (voice, cutoff) in SPEAKERS.items():
        if not available(voice):
            print(
                f"skipping {spk}: needs piper and models/piper/{voice}.onnx",
                file=sys.stderr,
            )
            continue
        for session, takes, k0 in (
            ("session1", SESSION1, 0),
            ("session2", SESSION2, 10),
        ):
            for pid, text in PHRASES.items():
                for k, (ls, ns, nw) in enumerate(takes):
                    wav = slur(speak(text, voice, ls, ns, nw), k0 + k, cutoff_hz=cutoff)
                    if session == "session2":  # a harder, less regular day
                        wav = dysarthric(
                            wav,
                            seed=zlib.crc32(f"{spk}/{pid}/{k}".encode()),
                            severity=SEVERITY,
                        )
                    write_wav(OUT / spk / session / pid / f"{k + 1}.wav", wav)
        for word, text in EXTRA.items():
            for k, (ls, ns, nw) in enumerate(SESSION2):
                wav = dysarthric(
                    slur(speak(text, voice, ls, ns, nw), 20 + k, cutoff),
                    seed=500 + k,
                    severity=SEVERITY,
                )
                write_wav(OUT / spk / "session2" / word / f"{k + 1}.wav", wav)
        print(f"wrote {spk}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
