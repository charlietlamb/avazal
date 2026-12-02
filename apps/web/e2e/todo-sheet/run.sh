#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export DESIGN_BASE_URL="${DESIGN_BASE_URL:-http://127.0.0.1:3007}"
started=""
if ! curl -sf -m 5 "$DESIGN_BASE_URL/dev/todo-sheet" >/dev/null 2>&1; then
  port="${DESIGN_BASE_URL##*:}"
  bun x vite dev --host 127.0.0.1 --port "$port" --strictPort >"${TMPDIR:-/tmp}/todo-sheet-vite.log" 2>&1 &
  started=$!
  trap 'kill "$started" 2>/dev/null || true' EXIT
  for _ in $(seq 1 90); do
    curl -sf -m 5 "$DESIGN_BASE_URL/dev/todo-sheet" >/dev/null 2>&1 && break
    sleep 2
  done
  curl -sf -m 60 "$DESIGN_BASE_URL/dev/todo-sheet?board=01-views-open" >/dev/null
fi
status=0
bun x playwright test -c e2e/todo-sheet.config.ts "$@" || status=$?
if [ -f test-results/todo-sheet/report.md ]; then
  cat test-results/todo-sheet/report.md
fi
exit "$status"
