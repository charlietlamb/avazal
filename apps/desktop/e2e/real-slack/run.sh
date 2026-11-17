#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
cd "$ROOT"
export E2E_REAL_SLACK=1 E2E_OFFLINE=0
export E2E_WEB_HOST=localhost E2E_WEB_PORT=3015
export SLACK_CLIENT_ID="$SLACK_DEV_APP_CLIENT_ID"
export SLACK_CLIENT_SECRET="$SLACK_DEV_APP_CLIENT_SECRET"
export SLACK_REDIRECT_URL="http://localhost:3015/api/auth/oauth2/callback/slack"
export SLACK_SIGNING_SECRET="${SLACK_SIGNING_SECRET:-real-slack-relay}"
bun apps/desktop/e2e/real-slack/check.ts SLACK_PARITY_STATE
exec bash apps/desktop/e2e/run.sh --grep @real-slack "$@"
