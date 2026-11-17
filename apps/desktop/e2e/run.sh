#!/usr/bin/env bash
set -euo pipefail

E2E="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$(cd "$E2E/.." && pwd)"
if [[ "$(uname -s)" = Linux && -z "${E2E_DESKTOP_DISPLAY:-}" ]] && ! command -v xvfb-run >/dev/null; then
  export E2E_DESKTOP_DISPLAY=headless
  export E2E_DESKTOP_VISIBLE="${E2E_DESKTOP_VISIBLE-1}"
fi
if [[ "$(uname -s)" = Linux && -z "${E2E_DESKTOP_DISPLAY:-}" ]]; then
  export E2E_DESKTOP_DISPLAY=xvfb
  export E2E_DESKTOP_VISIBLE="${E2E_DESKTOP_VISIBLE-1}"
  exec xvfb-run -a --server-args="-screen 0 1920x1080x24" bash "$0" "$@"
fi
if [[ -n "${E2E_DESKTOP_VISIBLE:-}" && -z "${NSC_INSTANCE_ID:-}" && "${E2E_DESKTOP_DISPLAY:-}" != xvfb && "${E2E_DESKTOP_DISPLAY:-}" != headless ]]; then
  echo "Visible Electron QA is disabled on this shared desktop. Run hidden tests instead." >&2
  exit 1
fi
ELECTRON_EXEC_PATH="$(bash "$DESKTOP/scripts/dev-app.sh" qa)"
export ELECTRON_EXEC_PATH
export E2E_RUN="${E2E_RUN:-desktop_$$}"
if [[ -z "${E2E_REAL_SLACK:-}" ]]; then
  export SLACK_CLIENT_ID=e2e SLACK_CLIENT_SECRET=e2e
  export SLACK_API_URL="http://127.0.0.1:9/slack/api"
  export SLACK_AUTHORIZATION_URL="http://127.0.0.1:9/slack/authorize"
  export SLACK_TOKEN_URL="http://127.0.0.1:9/slack/token"
fi
BUILD_NODE_OPTIONS="${NODE_OPTIONS:-}"
if [[ "$BUILD_NODE_OPTIONS" != *max-old-space-size* ]]; then
  BUILD_NODE_OPTIONS="${BUILD_NODE_OPTIONS:+$BUILD_NODE_OPTIONS }--max-old-space-size=8192"
fi
(cd "$DESKTOP" && NODE_OPTIONS="$BUILD_NODE_OPTIONS" bun run build >/dev/null)
exec bash "$DESKTOP/../web/e2e/stack.sh" node "$DESKTOP/node_modules/@playwright/test/cli.js" test --config "$E2E/playwright.config.ts" "$@"
