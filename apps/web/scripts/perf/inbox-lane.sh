#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
SEED="${SEED:-1500}"
SENDS="${SENDS:-20}"
RUN="lane$$"
WORK="$(mktemp -d)"
ADMIN_URL="postgres://postgres:postgres@127.0.0.1:5433/postgres"
DB_URL="postgres://postgres:postgres@127.0.0.1:5433/$RUN"
LOCALSTACK="http://127.0.0.1:4566"
CONTROL_PORT=4593
SIGNER_PORT=4592
SERVER_PORT=3919
WEB_PORT=3925
PIDS=()

aws_local() {
  AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test \
    aws --endpoint-url "$LOCALSTACK" --region us-east-2 "$@"
}

sql() {
  psql "$DB_URL" -Atc "$1"
}

cleanup() {
  local code=$?
  if [ "$code" -ne 0 ]; then
    for log in fake server web; do
      echo "--- $log.log" >&2
      tail -20 "$WORK/$log.log" >&2 2>/dev/null || true
    done
  fi
  for pid in ${PIDS[@]+"${PIDS[@]}"}; do kill -9 "$pid" 2>/dev/null || true; done
  [ -n "${QUEUE_URL:-}" ] && aws_local sqs delete-queue --queue-url "$QUEUE_URL" >/dev/null 2>&1
  [ -n "${DLQ_URL:-}" ] && aws_local sqs delete-queue --queue-url "$DLQ_URL" >/dev/null 2>&1
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $RUN WITH (FORCE)" >/dev/null 2>&1 || true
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

for port in "$CONTROL_PORT" "$SIGNER_PORT" "$SERVER_PORT" "$WEB_PORT"; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "port $port is already in use" >&2
    exit 1
  fi
done

cd "$ROOT"
docker compose up -d --wait postgres localstack >/dev/null
psql "$ADMIN_URL" -qc "CREATE DATABASE $RUN"
DATABASE_URL="$DB_URL" bun run db:migrate >/dev/null 2>&1

DLQ_URL="$(aws_local sqs create-queue --queue-name "$RUN-dlq.fifo" \
  --attributes FifoQueue=true --query QueueUrl --output text)"
DLQ_ARN="$(aws_local sqs get-queue-attributes --queue-url "$DLQ_URL" \
  --attribute-names QueueArn --query Attributes.QueueArn --output text)"
QUEUE_URL="$(aws_local sqs create-queue --queue-name "$RUN.fifo" \
  --attributes "{\"FifoQueue\":\"true\",\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"$DLQ_ARN\\\",\\\"maxReceiveCount\\\":\\\"5\\\"}\"}" \
  --query QueueUrl --output text)"

bun apps/server/scripts/perf/fake-gmail.ts "$SEED" "$CONTROL_PORT" >"$WORK/fake.log" 2>&1 &
PIDS+=($!)
wait_for "fake gmail" "grep -q 'fake gmail' '$WORK/fake.log'" 60
FAKE_URL="$(sed -n 's/^fake gmail \([^ ]*\).*/\1/p' "$WORK/fake.log")"

bun apps/server/scripts/perf/push-signer.ts "$SIGNER_PORT" >"$WORK/signer.log" 2>&1 &
PIDS+=($!)
wait_for "push signer" "grep -q 'push signer' '$WORK/signer.log'" 30

export DATABASE_URL="$DB_URL"
export BETTER_AUTH_SECRET=lane-secret-lane-secret-lane-secret
export GOOGLE_CLIENT_ID=lane GOOGLE_CLIENT_SECRET=lane GMAIL_PUBSUB_TOPIC=projects/lane/topics/gmail
export GMAIL_TOKEN_URL="$FAKE_URL/token" GMAIL_USERINFO_URL="$FAKE_URL/userinfo"
export GMAIL_AUTHORIZATION_URL="$FAKE_URL/o/oauth2/v2/auth" GMAIL_API_URL="$FAKE_URL"
export GOOGLE_REVOKE_URL="$FAKE_URL/revoke"
export BETTER_AUTH_URL="http://127.0.0.1:$SERVER_PORT" WEB_URL="http://localhost:$WEB_PORT"
export AUTH_TRUSTED_ORIGINS="http://localhost:$WEB_PORT"
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
KMS_CLI="aws --endpoint-url $LOCALSTACK --region us-east-2 kms" \
  bash docker/localstack/create-keys.sh
export AWS_ENDPOINT_URL_SQS="$LOCALSTACK" MAIL_QUEUE_URL="$QUEUE_URL"
export DATA_KMS_KEY_ID=alias/avazal-data AWS_ENDPOINT_URL_KMS="$LOCALSTACK"
export MAIL_QUEUE_WAIT_SECONDS=1 MAIL_QUEUE_VISIBILITY_SECONDS=5
export WORKER_ENABLED=true PORT="$SERVER_PORT" MAIL_LOCAL_SCHEDULES=true
export GMAIL_PUSH_JWKS_URL="http://127.0.0.1:$SIGNER_PORT/certs"
export GMAIL_PUSH_AUDIENCE=https://api.avazal.com/webhooks/gmail
export GMAIL_PUSH_SERVICE_ACCOUNT=gmail-push-invoker@avazal-prod.iam.gserviceaccount.com
export FAKE_CONTROL_URL="http://127.0.0.1:$CONTROL_PORT" SIGNER_URL="http://127.0.0.1:$SIGNER_PORT"
export SERVER_LOG="$WORK/server.log"
export MEDIA_DIR="${MEDIA_DIR:-$ROOT/docs/plans/media}" EXPECTED_THREADS="${EXPECTED_THREADS:-500}"
mkdir -p "$MEDIA_DIR"

bun run apps/server/src/server.ts >"$SERVER_LOG" 2>&1 &
PIDS+=($!)
wait_for "server" "curl -sf http://127.0.0.1:$SERVER_PORT/healthz >/dev/null" 60

(cd apps/web && PORT="$WEB_PORT" AUTH_SERVER_URL="$BETTER_AUTH_URL" exec node .output/server/index.mjs >"$WORK/web.log" 2>&1) &
PIDS+=($!)
wait_for "web" "curl -sf http://localhost:$WEB_PORT/ >/dev/null" 60

bun apps/web/scripts/perf/inbox-lane.ts
