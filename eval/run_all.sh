#!/usr/bin/env bash
# Run the whole evaluation in order and refresh the README / deck tables.
#   bash eval/run_all.sh            (host: needs .venv with torch, models/wavlm-base-plus)
# The normal-assistant baseline runs inside the COMPARE_ASR image (whisper-small is baked in there):
#   COMPARE_ASR=1 docker compose build   (once)
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PY:-.venv/bin/python}
$PY eval/calibrate.py
$PY eval/heldout.py
if docker image inspect pehchaan:wavlm-asr1 >/dev/null 2>&1; then
  docker run --rm --network none -e COMPARE_ASR=1 -e NUMBA_CACHE_DIR=/tmp/numba \
    -v "$PWD/backend:/srv/backend" -v "$PWD/eval:/srv/eval" pehchaan:wavlm-asr1 \
    sh -c "python /srv/eval/heldout.py --baseline && chown -R $(id -u):$(id -g) /srv/eval"
else
  echo "baseline skipped: build the COMPARE_ASR image first (COMPARE_ASR=1 docker compose build)"
fi
$PY eval/reject_tests.py
$PY eval/det.py
$PY eval/sweep.py
$PY eval/real_user.py
$PY eval/report.py --write-docs
$PY eval/report.py --check
