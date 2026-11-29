#!/usr/bin/env bash
# Run the whole evaluation in order and refresh the README / deck tables.
#   bash eval/run_all.sh            (host: needs .venv with torch, models/wavlm-base-plus)
# The normal-assistant baseline runs inside the COMPARE_ASR image (whisper-small is baked in there):
#   COMPARE_ASR=1 docker compose build   (once)
# TORGO (real dysarthric speech) runs too when eval/private/torgo-* exist (python eval/import_torgo.py).
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PY:-.venv/bin/python}
IMG=$(docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^pehchaan:wavlm-asr1' | head -1 || true)
groups=(main)
ls -d eval/private/torgo-* >/dev/null 2>&1 && groups+=(torgo)
for g in "${groups[@]}"; do
  $PY eval/calibrate.py --group "$g"
  $PY eval/heldout.py --group "$g"
  if [[ -n "$IMG" ]]; then
    docker run --rm --network none -e COMPARE_ASR=1 -e NUMBA_CACHE_DIR=/tmp/numba \
      -v "$PWD/backend:/srv/backend" -v "$PWD/eval:/srv/eval" "$IMG" \
      sh -c "python /srv/eval/heldout.py --group $g --baseline --no-ab && chown -R $(id -u):$(id -g) /srv/eval"
  else
    echo "baseline skipped: build the COMPARE_ASR image first (COMPARE_ASR=1 docker compose build)"
  fi
  $PY eval/reject_tests.py --group "$g"
done
$PY eval/det.py
$PY eval/sweep.py
$PY eval/real_user.py
$PY eval/report.py --write-docs
$PY eval/report.py --check
