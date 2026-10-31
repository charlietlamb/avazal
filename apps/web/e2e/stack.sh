#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
RUN="${E2E_RUN:-e2e$$}"
DATABASE="${E2E_DATABASE:-$RUN}"
QUEUE_PREFIX="${E2E_QUEUE_PREFIX:-$RUN}"
SERVER_PORT="${E2E_SERVER_PORT:-3073}"
WEB_PORT="${E2E_WEB_PORT:-3075}"
GMAIL_PORT="${E2E_GMAIL_PORT:-3077}"
GMAIL_CONTROL_PORT="${E2E_GMAIL_CONTROL_PORT:-3078}"
SLACK_PORT="${E2E_SLACK_PORT:-}"
SLACK_CONTROL_PORT="${E2E_SLACK_CONTROL_PORT:-$((${SLACK_PORT:-0} + 1))}"
WORK="$(mktemp -d)"
ADMIN_URL="postgres://postgres:postgres@127.0.0.1:5433/postgres"
DB_URL="postgres://postgres:postgres@127.0.0.1:5433/$DATABASE"
LOCALSTACK="${LOCALSTACK_URL:-http://127.0.0.1:4566}"
BUCKET_PREFIX="$(echo "$QUEUE_PREFIX" | tr '_' '-' | tr '[:upper:]' '[:lower:]')"
PIDS=()

aws_local() {
  AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test \
    aws --endpoint-url "$LOCALSTACK" --region us-east-2 "$@"
}

cleanup() {
  local code=$?
  if [ "$code" -ne 0 ]; then
    for log in seed-chat gmail slack server web; do
      echo "--- $log.log" >&2
      tail -40 "$WORK/$log.log" >&2 2>/dev/null || true
    done
  fi
  for pid in "${PIDS[@]}"; do
    pkill -TERM -P "$pid" 2>/dev/null || true
    kill -TERM "$pid" 2>/dev/null || true
  done
  for queue in $(aws_local sqs list-queues --queue-name-prefix "$QUEUE_PREFIX-" \
    --query 'QueueUrls[]' --output text 2>/dev/null); do
    aws_local sqs delete-queue --queue-url "$queue" >/dev/null 2>&1 || true
  done
  aws_local s3 rb "s3://$BUCKET_PREFIX-attachments" --force >/dev/null 2>&1 || true
  if [ -z "${E2E_KEEP_DB:-}" ]; then
    psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $DATABASE WITH (FORCE)" >/dev/null 2>&1 || true
  fi
  rm -rf "$WORK"
}
trap cleanup EXIT

wait_for() {
  local description="$1" check="$2" limit="${3:-120}"
  for _ in $(seq 1 $((limit * 4))); do
    if eval "$check"; then return 0; fi
    sleep 0.25
  done
  echo "timed out waiting for $description" >&2
  exit 1
}

for port in "$SERVER_PORT" "$WEB_PORT" "$GMAIL_PORT" "$GMAIL_CONTROL_PORT" \
  ${SLACK_PORT:+"$SLACK_PORT" "$SLACK_CONTROL_PORT"}; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "port $port is already in use" >&2
    exit 1
  fi
done

cd "$ROOT"
if ! { psql "$ADMIN_URL" -qAtc "SELECT 1" >/dev/null 2>&1 \
  && curl -sf -m 10 "$LOCALSTACK/_localstack/health" >/dev/null; }; then
  docker compose up -d --no-recreate --wait postgres localstack >/dev/null
fi
if [ -z "${E2E_KEEP_DB:-}" ]; then
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $DATABASE WITH (FORCE)" >/dev/null
fi
if [ -z "$(psql "$ADMIN_URL" -qAtc "SELECT 1 FROM pg_database WHERE datname = '$DATABASE'")" ]; then
  psql "$ADMIN_URL" -qc "CREATE DATABASE $DATABASE"
fi
DATABASE_URL="$DB_URL" bun run db:migrate >"$WORK/migrate.log" 2>&1

AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test QUEUE_PREFIX="$QUEUE_PREFIX" \
  SQS_CLI="aws --endpoint-url $LOCALSTACK --region us-east-2 sqs" \
  bash docker/localstack/create-queues.sh
AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test QUEUE_PREFIX="$BUCKET_PREFIX" \
  S3_CLI="aws --endpoint-url $LOCALSTACK --region us-east-2 s3api" \
  bash docker/localstack/create-buckets.sh
AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test \
  KMS_CLI="aws --endpoint-url $LOCALSTACK --region us-east-2 kms" \
  bash docker/localstack/create-keys.sh
QUEUES="$LOCALSTACK/000000000000/$QUEUE_PREFIX"
MAIL_QUEUE_URL="$QUEUES-sync.fifo"
AI_QUEUE_URL="$QUEUES-ai"
AI_BACKFILL_QUEUE_URL="$QUEUES-ai-backfill"
OUTBOX_QUEUE_URL="$QUEUES-outbox"

export DATABASE_URL="$DB_URL"
export BETTER_AUTH_SECRET="e2e-secret-e2e-secret-e2e-secret-e2e"
export BETTER_AUTH_URL="http://127.0.0.1:$WEB_PORT"
export AUTH_SERVER_URL="http://127.0.0.1:$SERVER_PORT"
export AUTH_TRUSTED_ORIGINS="http://127.0.0.1:$WEB_PORT"
export GOOGLE_CLIENT_ID=e2e GOOGLE_CLIENT_SECRET=e2e
export ANTHROPIC_API_KEY=e2e-unused TYPESAFE_API_KEY=e2e-unused
export TYPESAFE_API_URL="http://127.0.0.1:$GMAIL_CONTROL_PORT/jev/v1/systemone"
export GMAIL_PUBSUB_TOPIC=projects/e2e/topics/gmail
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
export AWS_ENDPOINT_URL_SQS="$LOCALSTACK" MAIL_QUEUE_URL AI_QUEUE_URL
export AI_BACKFILL_QUEUE_URL OUTBOX_QUEUE_URL
export AWS_ENDPOINT_URL_S3="$LOCALSTACK" ATTACHMENTS_BUCKET="$BUCKET_PREFIX-attachments"
export DATA_KMS_KEY_ID=alias/avazal-data AWS_ENDPOINT_URL_KMS="$LOCALSTACK"
export MAIL_QUEUE_WAIT_SECONDS=1 OUTBOX_QUEUE_WAIT_SECONDS=1 AI_QUEUE_WAIT_SECONDS=1
export MAIL_UNDO_SECONDS="${E2E_UNDO_SECONDS:-5}"
export MAIL_SEND_RETRY_BASE="${E2E_SEND_RETRY_BASE:-2 seconds}"
export RAMP_START_PER_DAY="${E2E_RAMP_PER_DAY:-3}" RAMP_WORKDAY_START_HOUR=0
export WORKER_ENABLED=true MAIL_LOCAL_SCHEDULES=false DEV_SANDBOX=true
export SLACK_REDIRECT_URL=""
export HOST=127.0.0.1 PORT="$SERVER_PORT"
export E2E_WEB_URL="http://127.0.0.1:$WEB_PORT"
GMAIL_URL="http://127.0.0.1:$GMAIL_PORT"
export GMAIL_API_URL="$GMAIL_URL" GMAIL_TOKEN_URL="$GMAIL_URL/token"
export GOOGLE_REVOKE_URL="$GMAIL_URL/revoke"
export GMAIL_AUTHORIZATION_URL="$GMAIL_URL/o/oauth2/v2/auth"
export GMAIL_USERINFO_URL="$GMAIL_URL/userinfo"
export POSTMASTER_API_URL="$GMAIL_URL"
export GOOGLE_CALENDAR_API_URL="$GMAIL_URL"
export GOOGLE_CALENDAR_WEBHOOK_URL="http://127.0.0.1:$SERVER_PORT/webhooks/calendar"
export E2E_GMAIL_CONTROL_URL="http://127.0.0.1:$GMAIL_CONTROL_PORT"

bun run apps/server/scripts/seed-chat.ts canonical >"$WORK/seed-chat.log" 2>&1

GOOGLE_FAKE_LOG_REQUESTS=true bun run apps/server/scripts/e2e/stack-gmail-fake.ts "$GMAIL_PORT" "$GMAIL_CONTROL_PORT" >"$WORK/gmail.log" 2>&1 &
PIDS+=($!)
wait_for "gmail fake" "curl -sf -m 10 $E2E_GMAIL_CONTROL_URL/healthz >/dev/null" 30

if [ -n "$SLACK_PORT" ]; then
  bun run apps/server/scripts/e2e/stack-slack-fake.ts "$SLACK_PORT" "$SLACK_CONTROL_PORT" >"$WORK/slack.log" 2>&1 &
  PIDS+=($!)
  SLACK_URL="http://127.0.0.1:$SLACK_PORT"
  export SLACK_CLIENT_ID=fake-client-id SLACK_CLIENT_SECRET=fake-client-secret
  export SLACK_API_URL="$SLACK_URL/api" SLACK_TOKEN_URL="$SLACK_URL/api/oauth.v2.access"
  export SLACK_AUTHORIZATION_URL="$SLACK_URL/oauth/v2/authorize"
  export E2E_SLACK_CONTROL_URL="http://127.0.0.1:$SLACK_CONTROL_PORT"
  wait_for "slack fake" "curl -sf -m 10 $E2E_SLACK_CONTROL_URL/healthz >/dev/null" 30
fi

bun run apps/server/src/server.ts >"$WORK/server.log" 2>&1 &
PIDS+=($!)
wait_for "server" "curl -sf -m 10 http://127.0.0.1:$SERVER_PORT/healthz >/dev/null" 60

if [ "${E2E_WEB_MODE:-dev}" = "production" ]; then
  (cd apps/web && bun x vite build >"$WORK/build.log" 2>&1)
  (cd apps/web && HOST=127.0.0.1 PORT="$WEB_PORT" exec bun .output/server/index.mjs >"$WORK/web.log" 2>&1) &
else
  (cd apps/web && PORT="$WEB_PORT" exec bun x vite dev --host 127.0.0.1 --port "$WEB_PORT" --strictPort >"$WORK/web.log" 2>&1) &
fi
PIDS+=($!)
wait_for "web" "curl -sf -m 10 $E2E_WEB_URL/ >/dev/null" 120

echo "stack ready web=$E2E_WEB_URL server=$AUTH_SERVER_URL db=$DATABASE"
"$@"
