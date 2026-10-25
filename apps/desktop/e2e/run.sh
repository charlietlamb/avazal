#!/usr/bin/env bash
set -euo pipefail

E2E="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$(cd "$E2E/.." && pwd)"
export E2E_RUN="${E2E_RUN:-desktop_$$}"
export SLACK_CLIENT_ID=e2e SLACK_CLIENT_SECRET=e2e
export SLACK_API_URL="http://127.0.0.1:9/slack/api"
export SLACK_AUTHORIZATION_URL="http://127.0.0.1:9/slack/authorize"
export SLACK_TOKEN_URL="http://127.0.0.1:9/slack/token"
(cd "$DESKTOP" && bun run build >/dev/null)
exec bash "$DESKTOP/../web/e2e/stack.sh" node "$DESKTOP/node_modules/@playwright/test/cli.js" test --config "$E2E/playwright.config.ts" "$@"
