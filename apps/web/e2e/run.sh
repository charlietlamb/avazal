#!/usr/bin/env bash
set -euo pipefail

E2E="$(cd "$(dirname "$0")" && pwd)"
export E2E_RUN="${E2E_RUN:-e2e_$$}"
exec bash "$E2E/stack.sh" "$E2E/../node_modules/.bin/playwright" test --config "$E2E/playwright.config.ts" "$@"
