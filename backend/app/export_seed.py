"""Write the current profile into backend/seed/ so a fresh `docker compose up` loads it as the demo.

    docker compose exec app python -m app.export_seed            (writes /srv/backend/seed in the container)
    docker compose exec app python -m app.export_seed --out /data/seed_export   (then copy it out)

Takes every enrol sample of every phrase, plus the held-out clips recorded on the Debug page
(DATA_DIR/recordings/demo_clips/<phrase id>.wav, and haan / nahi / galat for the confirm step).
"""

from __future__ import annotations

import argparse
import json
import logging
import shutil
import sys
from pathlib import Path

from . import db
from .config import settings

log = logging.getLogger("pehchaan.export_seed")

DEMO_ORDER = ["paani", "dard", "bathroom", "madad", "beta", "theek"]
ANSWERS = {"sys-haan": "haan_clip", "sys-nahi": "nahi_clip", "sys-galat": "galat_clip"}


def export(out: Path) -> dict[str, object]:
    prof = db.get_profile()
    if prof is None:
        raise SystemExit("no profile to export")
    phrases = db.list_phrases()
    texts = {p["id"]: p for p in phrases}
    tmp = out.with_name(out.name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    (tmp / "samples").mkdir(parents=True)
    (tmp / "demo").mkdir()
    seed_phrases = []
    for p in phrases:
        files = []
        for k, s in enumerate(x for x in db.list_samples(p["id"]) if x["source"] == "enrol"):
            rel = f"samples/{p['id']}-{k + 1}.wav"
            shutil.copyfile(settings.data_dir / s["path"], tmp / rel)
            files.append(rel)
        entry = {"id": p["id"], "samples": files}
        if not p["is_system"]:
            entry.update(
                text=p["text"],
                sentence=p["sentence"],
                sentence_hi=p["sentence_hi"],
                urgent=bool(p["urgent"]),
                kind=p["kind"],
            )
        seed_phrases.append(entry)
    clips_dir = settings.data_dir / "recordings" / "demo_clips"
    demo = []
    extra: dict[str, str] = {}
    for f in sorted(clips_dir.glob("*.wav")) if clips_dir.exists() else []:
        rel = f"demo/{f.name}"
        shutil.copyfile(f, tmp / rel)
        if f.stem in ANSWERS:
            extra[ANSWERS[f.stem]] = rel
        elif f.stem in texts:
            p = texts[f.stem]
            demo.append(
                {
                    "id": f.stem,
                    "label": p["text"],
                    "label_hi": p["sentence_hi"] or p["text"],
                    "file": rel,
                    "expect": f.stem,
                    "answer": "haan",
                }
            )
        else:
            demo.append(
                {"id": f.stem, "label": f.stem, "label_hi": f.stem, "file": rel, "expect": None, "answer": "haan"}
            )
    demo.sort(key=lambda c: DEMO_ORDER.index(c["id"]) if c["id"] in DEMO_ORDER else 99)
    first = next((c for c in demo if c["expect"]), None)
    if first and "nahi_clip" in extra:
        demo.append(
            {
                **first,
                "id": f"{first['id']}-nahi",
                "answer": "nahi",
                "label": f"{first['label']}, then \"nahi\"",
                "label_hi": f"{first['label_hi']} → \"नहीं\"",
            }
        )
    urgent = next((c for c in demo if c["expect"] and texts[c["expect"]]["urgent"]), None)
    if urgent and "galat_clip" in extra:
        demo.append(
            {
                **urgent,
                "id": f"{urgent['id']}-galat",
                "then": "galat",
                "label": f"{urgent['label']}, \"haan\", then \"galat tha\"",
                "label_hi": f"{urgent['label_hi']} → \"हाँ\" → \"ग़लत था\"",
            }
        )
    seed = {
        "synthetic": False,
        "profile": {"speaker_name": prof["speaker_name"], "caregiver_name": prof["caregiver_name"]},
        "phrases": seed_phrases,
        "demo_clips": demo,
        **extra,
    }
    (tmp / "seed.json").write_text(json.dumps(seed, ensure_ascii=False, indent=1), encoding="utf-8")
    shutil.rmtree(out, ignore_errors=True)
    tmp.rename(out)
    return {"samples": sum(len(p["samples"]) for p in seed_phrases), "demo_clips": len(demo), **extra}


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=settings.seed_dir)
    a = ap.parse_args()
    log.info("exported to %s: %s", a.out, export(a.out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
