#!/usr/bin/env bash
set -euo pipefail

CONTROL_PORT=4593
SIGNER_PORT=4592
SERVER_PORT=3918
source "$(dirname "$0")/lane-env.sh"


bun apps/server/scripts/perf/push-signer.ts "$SIGNER_PORT" >"$WORK/signer.log" 2>&1 &
PIDS+=($!)
wait_for "push signer" "grep -q 'push signer' '$WORK/signer.log'" 30

export WORKER_ENABLED=true PORT="$SERVER_PORT" MAIL_LOCAL_SCHEDULES=true
export GMAIL_PUSH_JWKS_URL="http://127.0.0.1:$SIGNER_PORT/certs"
export GMAIL_PUSH_AUDIENCE=https://api.avazal.com/webhooks/gmail
export GMAIL_PUSH_SERVICE_ACCOUNT=gmail-push-invoker@avazal-prod.iam.gserviceaccount.com
export FAKE_CONTROL_URL="http://127.0.0.1:$CONTROL_PORT" SIGNER_URL="http://127.0.0.1:$SIGNER_PORT"
export SERVER_LOG="$WORK/server.log"

bun apps/server/scripts/perf/push-lane.ts
