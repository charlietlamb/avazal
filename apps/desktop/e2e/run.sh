#!/usr/bin/env bash
set -euo pipefail

E2E="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$(cd "$E2E/.." && pwd)"
export E2E_RUN="${E2E_RUN:-desktop_$$}"
(cd "$DESKTOP" && bun run build >/dev/null)
exec bash "$DESKTOP/../web/e2e/stack.sh" node "$DESKTOP/node_modules/@playwright/test/cli.js" test --config "$E2E/playwright.config.ts" "$@"
