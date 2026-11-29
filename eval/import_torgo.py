"""Real dysarthric speech for the evaluation: TORGO (people with cerebral palsy or ALS, English single words).

Reads the TORGO parquet files (the Hugging Face copy "abnerh/TORGO-database", downloaded into
eval/private/corpus/torgo/) and writes, per speaker with dysarthria,
    eval/private/torgo-<speaker>/session1/<word>/{1,2,3}.wav     (teaching: their first 3 recordings)
    eval/private/torgo-<speaker>/session2/<word>/*.wav           (testing: later recordings, other sessions first)
    eval/private/torgo-<speaker>/session2/<other word>/1.wav     (words never taught, for the reject test)
"yes" and "no" become the speaker's haan / nahi when recorded often enough. Nothing from TORGO is ever
committed: it stays in eval/private (git-ignored) and the results only report numbers.

    python eval/import_torgo.py
"""

from __future__ import annotations

import json
import re
import shutil
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

RAW = Path(__file__).resolve().parent / "private" / "corpus" / "torgo" / "data"
OUT = Path(__file__).resolve().parent / "private"
VOCAB = 8  # words per speaker, like a small personal phrase set
MIN_TAKES = 3  # at least 2 to teach + 1 to test (3 to teach when there are 4 or more)
MAX_TEST = 4
EXTRA = 10  # never-taught words per speaker
SYSTEM = {"yes": "sys-haan", "no": "sys-nahi"}


def clean(text: str) -> str:
    return re.sub(r"[^a-z' ]", "", str(text).lower()).strip()


def session_key(group: str) -> tuple[int, str]:
    """Groups look like "<session>_<utterance>", e.g. "3_0026": sort by session, then utterance."""
    m = re.match(r"\D*(\d+)", group)
    return (int(m.group(1)) if m else 0, group)


def read_rows() -> list[dict[str, Any]]:
    import pyarrow.parquet as pq

    rows = []
    for f in sorted(RAW.glob("*.parquet")):
        pf = pq.ParquetFile(f)
        for g in range(
            pf.metadata.num_row_groups
        ):  # one row group at a time: low memory
            for r in pf.read_row_group(
                g, columns=["audio", "transcription", "speech_status"]
            ).to_pylist():
                if r["speech_status"] != "dysarthria":
                    continue
                label = clean(r["transcription"])
                if not label or " " in label:
                    continue
                parts = Path(r["audio"]["path"]).stem.split("_")
                if len(parts) < 4:
                    continue
                rows.append(
                    {
                        "speaker": parts[0],
                        "group": f"{parts[1]}_{parts[3]}",
                        "mic": parts[2],
                        "label": label,
                        "wav": r["audio"]["bytes"],
                    }
                )
    return rows


def one_mic_each(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """TORGO records every utterance with two microphones: keep one copy, the speaker's most common mic."""
    mic_n = Counter((r["speaker"], r["mic"]) for r in rows)
    rows.sort(
        key=lambda r: (r["speaker"], r["group"], -mic_n[(r["speaker"], r["mic"])])
    )
    seen, out = set(), []
    for r in rows:
        key = (r["speaker"], r["group"])
        if key not in seen:
            seen.add(key)
            out.append(r)
    return out


def write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def main() -> int:
    if not RAW.exists():
        print(
            "TORGO parquet files not found in eval/private/corpus/torgo/data (see eval/README.md)",
            file=sys.stderr,
        )
        return 1
    rows = one_mic_each(read_rows())
    by_spk: dict[str, dict[str, list[dict[str, Any]]]] = defaultdict(
        lambda: defaultdict(list)
    )
    for r in rows:
        by_spk[r["speaker"]][r["label"]].append(r)
    index = []
    for spk, words in sorted(by_spk.items()):
        for takes in words.values():
            takes.sort(key=lambda r: session_key(r["group"]))
        eligible = sorted(
            (w for w, t in words.items() if len(t) >= MIN_TAKES and w not in SYSTEM),
            key=lambda w: (-len(words[w]), w),
        )
        vocab = eligible[:VOCAB]
        if len(vocab) < 4:
            continue
        sid = f"torgo-{spk.lower()}"
        shutil.rmtree(OUT / sid, ignore_errors=True)
        system = [w for w in SYSTEM if len(words.get(w, [])) >= MIN_TAKES]
        teach = {w: min(3, len(words[w]) - 1) for w in vocab + system}
        for w in vocab + system:
            folder = SYSTEM.get(w, w)
            takes = words[w]
            n = teach[w]
            for k, r in enumerate(takes[:n]):
                write(OUT / sid / "session1" / folder / f"{k + 1}.wav", r["wav"])
            # test on later recordings, preferring other sessions than the teaching ones
            taught_in = {session_key(r["group"])[0] for r in takes[:n]}
            rest = sorted(
                takes[n:],
                key=lambda r: (
                    session_key(r["group"])[0] in taught_in,
                    session_key(r["group"]),
                ),
            )
            for k, r in enumerate(rest[:MAX_TEST]):
                write(OUT / sid / "session2" / folder / f"{k + 1}.wav", r["wav"])
        others = sorted(
            (w for w in words if w not in vocab and w not in SYSTEM),
            key=lambda w: (-len(words[w]), w),
        )
        for w in others[:EXTRA]:
            write(OUT / sid / "session2" / w / "1.wav", words[w][0]["wav"])
        test = sum(min(MAX_TEST, len(words[w]) - teach[w]) for w in vocab)
        index.append(
            {
                "speaker": sid,
                "words": vocab,
                "haan_nahi": bool(system),
                "extra": len(others[:EXTRA]),
                "teach_takes": {w: teach[w] for w in vocab},
                "test": test,
            }
        )
        print(
            f"{sid}: {len(vocab)} words, teach takes {sorted(set(teach.values()))}, test clips {test}, "
            f"yes/no {'yes' if system else 'no'}"
        )
    (OUT / "torgo-index.json").write_text(json.dumps(index, indent=1), encoding="utf-8")
    print(f"{len(index)} speakers with dysarthria written to eval/private/torgo-*")
    return 0


if __name__ == "__main__":
    sys.exit(main())
