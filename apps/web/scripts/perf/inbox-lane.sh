#!/usr/bin/env bash
set -euo pipefail

CONTROL_PORT=4593
SIGNER_PORT=4592
SERVER_PORT=3919
WEB_PORT=3925
LANE_LOGS="fake server web"
source "$(dirname "$0")/../../../server/scripts/perf/lane-env.sh"
ports_free "$WEB_PORT"

bun apps/server/scripts/perf/push-signer.ts "$SIGNER_PORT" >"$WORK/signer.log" 2>&1 &
PIDS+=($!)
wait_for "push signer" "grep -q 'push signer' '$WORK/signer.log'" 30

export WORKER_ENABLED=true PORT="$SERVER_PORT" MAIL_LOCAL_SCHEDULES=true
export GMAIL_PUSH_JWKS_URL="http://127.0.0.1:$SIGNER_PORT/certs"
export GMAIL_PUSH_AUDIENCE=https://api.avazal.com/webhooks/gmail
export GMAIL_PUSH_SERVICE_ACCOUNT=gmail-push-invoker@avazal-prod.iam.gserviceaccount.com
export FAKE_CONTROL_URL="http://127.0.0.1:$CONTROL_PORT" SIGNER_URL="http://127.0.0.1:$SIGNER_PORT"
export SERVER_LOG="$WORK/server.log"
export MEDIA_DIR="${MEDIA_DIR:-$ROOT/apps/web/test-results/inbox-lane}" EXPECTED_THREADS="${EXPECTED_THREADS:-500}"
mkdir -p "$MEDIA_DIR"

bun run apps/server/src/server.ts >"$SERVER_LOG" 2>&1 &
PIDS+=($!)
wait_for "server" "curl -sf http://127.0.0.1:$SERVER_PORT/healthz >/dev/null" 60

(cd apps/web && PORT="$WEB_PORT" AUTH_SERVER_URL="$BETTER_AUTH_URL" exec node .output/server/index.mjs >"$WORK/web.log" 2>&1) &
PIDS+=($!)
wait_for "web" "curl -sf http://localhost:$WEB_PORT/ >/dev/null" 60

bun apps/web/scripts/perf/inbox-lane.ts
