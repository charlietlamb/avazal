#!/usr/bin/env bash
set -euo pipefail

BENCH="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$(cd "$BENCH/.." && pwd)"
export E2E_RUN="${E2E_RUN:-bench_$$}"
if [[ "$(uname -s)" = Linux && -z "${E2E_DESKTOP_DISPLAY:-}" ]]; then
  export E2E_DESKTOP_DISPLAY=headless
  export E2E_DESKTOP_VISIBLE="${E2E_DESKTOP_VISIBLE-1}"
fi
(cd "$DESKTOP" && bun run build >/dev/null)
exec bash "$DESKTOP/../web/e2e/stack.sh" node "$DESKTOP/node_modules/@playwright/test/cli.js" test --config "$BENCH/playwright.config.ts" "$@"
