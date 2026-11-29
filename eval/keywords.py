"""Was a normal assistant's transcript right? It is if it contains a keyword of the intended phrase."""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

KEYWORDS: dict[str, list[str]] = {
    k: v
    for k, v in json.loads(
        (Path(__file__).with_name("keywords.json")).read_text(encoding="utf-8")
    ).items()
    if not k.startswith("_")
}


def normalise(text: str) -> str:
    t = unicodedata.normalize("NFC", text or "").lower()
    t = t.replace("़", "")  # nukta: ड़ / ड both count
    return re.sub(r"[^\w\s]", " ", t)


def correct(transcript: str | None, phrase_id: str) -> bool:
    words = normalise(transcript or "")
    padded = f" {' '.join(words.split())} "
    for kw in KEYWORDS.get(phrase_id, []):
        k = normalise(kw).strip()
        if not k:
            continue
        if k.isascii():
            if f" {k} " in padded:
                return True
        elif k in padded:
            return True
    return False
