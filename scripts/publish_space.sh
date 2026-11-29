#!/usr/bin/env bash
# Publish the committed code as a Hugging Face Space (Docker SDK).
#   hf auth login                      (once, with a write token)
#   bash scripts/publish_space.sh [space-name]
# Uploads exactly what is committed in git (git archive HEAD), with deploy/space-README.md as the
# Space's README (front matter: sdk docker, app_port 3000). The Space builds the same Dockerfile.
set -euo pipefail
cd "$(dirname "$0")/.."
NAME=${1:-pehchaan}
USER_ID=$(python3 -c "from huggingface_hub import whoami; print(whoami()['name'])" 2>/dev/null || true)
[[ -n "$USER_ID" ]] || { echo "Not logged in. Run: hf auth login"; exit 1; }
OUT=$(mktemp -d)
git archive HEAD | tar -x -C "$OUT"
cp deploy/space-README.md "$OUT/README.md"
rm -rf "$OUT/docs" "$OUT/frontend/e2e"
hf repos create "$USER_ID/$NAME" --repo-type space --space-sdk docker --public --exist-ok
hf upload "$USER_ID/$NAME" "$OUT" . --repo-type space --commit-message "Publish Pehchaan"
echo "Space: https://huggingface.co/spaces/$USER_ID/$NAME"
echo "App:   https://${USER_ID,,}-${NAME}.hf.space"
rm -rf "$OUT"
