"""The languages Pehchaan speaks: name, BCP-47 code, the everyday words for yes / no / "it was wrong", and the
starter phrases. Recognition itself has no language: it compares a person's sounds with their own."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

DEFAULT = "hi"


@lru_cache(maxsize=1)
def table() -> dict[str, dict[str, Any]]:
    data: dict[str, dict[str, Any]] = json.loads(
        (Path(__file__).with_name("languages.json")).read_text(encoding="utf-8")
    )
    return data


def codes() -> list[str]:
    return list(table())


def valid(code: str | None) -> str:
    return code if code in table() else DEFAULT


def public() -> list[dict[str, Any]]:
    return [{"code": c, **{k: v for k, v in d.items() if k != "phrases"}} for c, d in table().items()]


def starter(code: str, pid: str) -> dict[str, str] | None:
    """(text, sentence, sentence_local) for a starter phrase in this language; Hindi keeps the app's own."""
    p = table()[valid(code)]["phrases"].get(pid)
    if p is None:
        return None
    return {"text": p["text"], "sentence": p.get("sentence_en", p["sentence"]), "sentence_local": p["sentence"]}


def asr_language(code: str) -> str:
    return table()[valid(code)]["bcp47"].split("-")[0]
