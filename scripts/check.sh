#!/usr/bin/env bash
# The gate: backend, frontend, Docker, end to end, eval, repository rules, offline run, size.
# Usage: bash scripts/check.sh            (everything)
#        bash scripts/check.sh --quick    (skip Docker, e2e and the offline run)
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
QUICK=0
[[ "${1:-}" == "--quick" ]] && QUICK=1
FAIL=0
PORT_CHECK=${PORT_CHECK:-3000}

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
ok() { printf '  \033[32mPASS\033[0m %s\n' "$*"; }
bad() { printf '  \033[31mFAIL\033[0m %s\n' "$*"; FAIL=1; }
skip() { printf '  \033[33mSKIP\033[0m %s\n' "$*"; }

PY=python3
[[ -x "$ROOT/.venv/bin/python" ]] && PY="$ROOT/.venv/bin/python"

wait_health() {
  for _ in $(seq 1 120); do
    if curl -fs "localhost:${PORT_CHECK}/api/health" | grep -q '"ok":true'; then return 0; fi
    sleep 2
  done
  return 1
}

# ---------------------------------------------------------------- 1. backend
step "1. Backend tests and lint"
if [[ $QUICK == 1 ]]; then
  (cd backend && "$PY" -m pytest -q) && ok "pytest (local)" || bad "pytest (local)"
else
  docker compose build >/dev/null && ok "docker compose build" || bad "docker compose build"
  docker compose run --rm --no-deps -e FEATURES=mfcc app pytest -q && ok "pytest (container, mfcc)" || bad "pytest (container, mfcc)"
  docker compose run --rm --no-deps app pytest -q tests/test_engine.py && ok "pytest engine (container, wavlm)" || bad "pytest engine (container, wavlm)"
fi
"$PY" -m pytest -q eval && ok "pytest eval" || bad "pytest eval"
"$PY" -m ruff check backend eval scripts && ok "ruff" || bad "ruff"

# ---------------------------------------------------------------- 2. frontend
step "2. Frontend typecheck, unit tests, build"
(cd frontend && npx tsc -b --noEmit 2>/dev/null || npx tsc -b) && ok "tsc" || bad "tsc"
(cd frontend && npx vitest --run) && ok "vitest" || bad "vitest"
(cd frontend && npm run build >/dev/null) && ok "vite build" || bad "vite build"

# ---------------------------------------------------------------- 3. docker
if [[ $QUICK == 0 ]]; then
  step "3. Docker run"
  CHECK=(-f docker-compose.yml -f scripts/compose.check.yml)
  docker compose "${CHECK[@]}" up -d --force-recreate >/dev/null 2>&1
  if wait_health; then
    ok "/api/health ok"
    if curl -s "localhost:${PORT_CHECK}/" | grep -q '<div id="root">'; then ok "serves our index.html"; else bad "index.html not served"; fi
    if curl -s "localhost:${PORT_CHECK}/caregiver" | grep -q 'Pehchaan'; then ok "SPA fallback"; else bad "SPA fallback"; fi
  else
    bad "/api/health never became ok"
    docker compose "${CHECK[@]}" logs --tail 40 app
  fi

  # ---------------------------------------------------------------- 4. end to end
  step "4. End to end (Playwright, against compose)"
  if [[ -d frontend/e2e ]] && ls frontend/e2e/*.ts >/dev/null 2>&1; then
    (cd frontend && BASE_URL="http://localhost:${PORT_CHECK}" npx playwright test) && ok "playwright" || bad "playwright"
  else
    skip "no e2e tests yet"
  fi
  docker compose "${CHECK[@]}" down >/dev/null 2>&1
else
  step "3-4. Docker and e2e"; skip "--quick"
fi

# ---------------------------------------------------------------- 5. eval
step "5. Eval results"
if [[ -f eval/report.py ]]; then
  "$PY" eval/report.py --check && ok "report.py --check" || bad "report.py --check"
else
  skip "eval/report.py not written yet"
fi

# ---------------------------------------------------------------- 6. rules
step "6. Repository rules"
mapfile -t TRACKED < <(git ls-files | grep -v '^scripts/check.sh$')
if ((${#TRACKED[@]})); then
  hits=$(grep -n -i -E 'co-authored-by|generated with|claude|anthropic|inspired by|based on' -- "${TRACKED[@]}" 2>/dev/null | grep -v '^frontend/package-lock.json' | grep -v -E '^\.(git|docker)ignore:[0-9]+:CLAUDE\.md$' || true)
  [[ -z "$hits" ]] && ok "no attribution words in tracked files" || { bad "attribution words:"; echo "$hits" | head -20; }

  hits=$(grep -n -E '^\s*(import|from)\s+reference|from ["'\'']\.*/?reference/|require\(["'\''].*reference/' -- "${TRACKED[@]}" 2>/dev/null || true)
  [[ -z "$hits" ]] && ok "no imports from reference/" || { bad "imports from reference/:"; echo "$hits"; }

  if [[ -d reference ]]; then
    names=()
    for f in reference/*/README.md; do
      t=$(grep -m1 -E '^# ' "$f" | sed -E 's/^# +//; s/ +[-—].*$//')
      [[ -n "$t" ]] && names+=("$t")
      a=$(head -1 "$f" | grep -o 'alt="[^".]*' | sed 's/alt="//')
      [[ -n "$a" ]] && names+=("$a")
    done
    found=""
    for n in "${names[@]}"; do
      h=$(grep -n -w -F -- "$n" "${TRACKED[@]}" 2>/dev/null | grep -v '^frontend/package-lock.json' || true)
      [[ -n "$h" ]] && found+="$n: $h"$'\n'
    done
    [[ -z "$found" ]] && ok "no reference project names (${#names[@]} checked)" || { bad "reference names found:"; echo "$found" | head -20; }
  else
    skip "reference/ not present; name check needs it"
  fi

  hits=$(grep -n -E 'api_key\s*[:=]\s*["'\''][^"'\'' ]+|\bsk-[A-Za-z0-9]{16,}|\bhf_[A-Za-z0-9]{16,}|token=[A-Za-z0-9]{8,}' -- "${TRACKED[@]}" 2>/dev/null || true)
  [[ -z "$hits" ]] && ok "no secrets" || { bad "possible secrets:"; echo "$hits"; }
fi

trailers=$(git log --format=%B | grep -c -i '^co-authored-by:' || true)
[[ "$trailers" -le 2 ]] && ok "co-author trailers on at most 2 commits ($trailers)" || bad "co-author trailers on $trailers commits (max 2)"
gen=$(git log --format=%B | grep -c -i -E 'generated with|inspired by' || true)
[[ "$gen" -eq 0 ]] && ok "no generated-with lines in history" || bad "attribution lines in history"

stray_audio=$(git ls-files '*.wav' '*.mp3' '*.webm' '*.ogg' '*.m4a' | grep -v -E '^(backend/seed/|frontend/public/sounds/)' || true)
[[ -z "$stray_audio" ]] && ok "no recordings tracked outside backend/seed and the alert sounds" || { bad "tracked audio:"; echo "$stray_audio"; }

bad_tracked=$(git ls-files | grep -E '^(CLAUDE\.md|PLAN\.md|PROMPT\.md|PROGRESS\.md|HUMAN_TASKS\.md|NOTES\.md|SUMMARY_FOR_SOHAM\.md|loop\.sh|\.env)$|^(reference|data|eval/private|models)/' || true)
[[ -z "$bad_tracked" ]] && ok "private files not tracked" || { bad "tracked private files:"; echo "$bad_tracked"; }

# ---------------------------------------------------------------- 7. offline
if [[ $QUICK == 0 ]]; then
  step "7. Offline run (network_mode: none)"
  OFF=(-f docker-compose.yml -f scripts/compose.check.yml -f scripts/compose.offline.yml)
  docker compose "${OFF[@]}" up -d --force-recreate >/dev/null 2>&1
  out=$(docker compose "${OFF[@]}" exec -T app python -m app.offline_probe 2>&1)
  echo "$out" | tail -5
  echo "$out" | grep -q 'OFFLINE_OK' && ok "health and a demo match work with no network" || bad "offline probe failed"
  docker compose "${OFF[@]}" down >/dev/null 2>&1
else
  step "7. Offline run"; skip "--quick"
fi

# ---------------------------------------------------------------- 8. size
step "8. Size of our own code"
lines=$(git ls-files | grep -E '\.(py|ts|tsx|css)$' | xargs cat 2>/dev/null | wc -l)
[[ "$lines" -gt 300 ]] && ok "$lines lines of our own code" || bad "only $lines lines"

echo
if [[ $FAIL == 0 ]]; then printf '\033[32mGATE PASSED\033[0m\n'; else printf '\033[31mGATE FAILED\033[0m\n'; fi
exit $FAIL
