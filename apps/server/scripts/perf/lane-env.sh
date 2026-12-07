#!/usr/bin/env bash

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
source "$ROOT/scripts/e2e/services.sh"
source "$ROOT/scripts/e2e/harness.sh"
SEED="${SEED:-1500}"
SENDS="${SENDS:-20}"
RUN="lane$$"
WORK="$(mktemp -d)"
WEB_PORT="${WEB_PORT:-3005}"
LANE_LOGS="${LANE_LOGS:-fake server connect}"
PIDS=()

sql() {
  psql "$DB_URL" -Atc "$1"
}

cleanup() {
  local code=$?
  if [ "$code" -ne 0 ]; then
    tail_logs "$WORK" 20 $LANE_LOGS
  fi
  stop_pids ${PIDS[@]+"${PIDS[@]}"}
  if [ -n "${LOCALSTACK_URL:-}" ]; then
    bun "$ROOT/packages/testing/scripts/aws-resources.ts" delete "$RUN" >/dev/null 2>&1 || true
  fi
  if [ -n "${ADMIN_URL:-}" ]; then
    psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $RUN WITH (FORCE)" >/dev/null 2>&1 || true
  fi
  services_down
  rm -rf "$WORK"
}
trap cleanup EXIT

ports_free "$CONTROL_PORT" ${SIGNER_PORT:+"$SIGNER_PORT"} "$SERVER_PORT"

cd "$ROOT"
services_up
ADMIN_URL="$E2E_ADMIN_URL"
DB_URL="${ADMIN_URL%/*}/$RUN"
psql "$ADMIN_URL" -qc "CREATE DATABASE $RUN"
DATABASE_URL="$DB_URL" bun run db:migrate >/dev/null 2>&1

eval "$(bun "$ROOT/packages/testing/scripts/aws-resources.ts" create "$RUN")"
LOCALSTACK="$LOCALSTACK_URL"

bun apps/server/scripts/perf/fake-gmail.ts "$SEED" "$CONTROL_PORT" >"$WORK/fake.log" 2>&1 &
PIDS+=($!)
wait_for "fake gmail" "grep -q 'fake gmail' '$WORK/fake.log'" 60
FAKE_URL="$(sed -n 's/^fake gmail \([^ ]*\).*/\1/p' "$WORK/fake.log")"

export DATABASE_URL="$DB_URL"
export BETTER_AUTH_SECRET=lane-secret-lane-secret-lane-secret
export GOOGLE_CLIENT_ID=lane GOOGLE_CLIENT_SECRET=lane GMAIL_PUBSUB_TOPIC=projects/lane/topics/gmail
export GMAIL_TOKEN_URL="$FAKE_URL/token" GMAIL_USERINFO_URL="$FAKE_URL/userinfo"
export GMAIL_AUTHORIZATION_URL="$FAKE_URL/o/oauth2/v2/auth" GMAIL_API_URL="$FAKE_URL"
export GOOGLE_REVOKE_URL="$FAKE_URL/revoke"
export BETTER_AUTH_URL="http://127.0.0.1:$SERVER_PORT" WEB_URL="http://localhost:$WEB_PORT"
export AUTH_TRUSTED_ORIGINS="http://localhost:$WEB_PORT" AUTH_PASSWORD_SIGN_IN=true
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
export AWS_ENDPOINT_URL_SQS="$LOCALSTACK" MAIL_QUEUE_URL AI_QUEUE_URL
export AI_BACKFILL_QUEUE_URL OUTBOX_QUEUE_URL
export AWS_ENDPOINT_URL_S3="$LOCALSTACK" ATTACHMENTS_BUCKET
export DATA_KMS_KEY_ID AWS_ENDPOINT_URL_KMS="$LOCALSTACK"
export MAIL_QUEUE_WAIT_SECONDS=1 MAIL_QUEUE_VISIBILITY_SECONDS=5
