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
CONTROL_PORT=4591
SERVER_PORT=3917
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
    for log in fake server connect; do
      echo "--- $log.log" >&2
      tail -20 "$WORK/$log.log" >&2 2>/dev/null || true
    done
  fi
  for pid in "${PIDS[@]}"; do kill -9 "$pid" 2>/dev/null || true; done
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

cd "$ROOT"
docker compose up -d --no-recreate --wait postgres localstack >/dev/null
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

export DATABASE_URL="$DB_URL"
export BETTER_AUTH_SECRET=lane-secret-lane-secret-lane-secret
export GOOGLE_CLIENT_ID=lane GOOGLE_CLIENT_SECRET=lane GMAIL_PUBSUB_TOPIC=projects/lane/topics/gmail
export GMAIL_TOKEN_URL="$FAKE_URL/token" GMAIL_USERINFO_URL="$FAKE_URL/userinfo"
export GMAIL_AUTHORIZATION_URL="$FAKE_URL/o/oauth2/v2/auth" GMAIL_API_URL="$FAKE_URL"
export GOOGLE_REVOKE_URL="$FAKE_URL/revoke"
export BETTER_AUTH_URL="http://127.0.0.1:$SERVER_PORT" WEB_URL=http://localhost:3005
export AUTH_TRUSTED_ORIGINS=http://localhost:3005
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
KMS_CLI="aws --endpoint-url $LOCALSTACK --region us-east-2 kms" \
  bash docker/localstack/create-keys.sh
export AWS_ENDPOINT_URL_SQS="$LOCALSTACK" MAIL_QUEUE_URL="$QUEUE_URL"
export DATA_KMS_KEY_ID=alias/avazal-data AWS_ENDPOINT_URL_KMS="$LOCALSTACK"
export MAIL_QUEUE_WAIT_SECONDS=1 MAIL_QUEUE_VISIBILITY_SECONDS=5
export WORKER_ENABLED=true PORT="$SERVER_PORT"

start_server() {
  bun run apps/server/src/server.ts >>"$WORK/server.log" 2>&1 &
  SERVER_PID=$!
  PIDS+=("$SERVER_PID")
  wait_for "worker polling" "[ \$(grep -c 'worker polling' '$WORK/server.log') -ge $1 ]" 60
}

status_of() {
  sql "select status from mail_accounts where id = '$1'"
}

messages_of() {
  sql "select count(*) from mail_messages where account_id = '$1'"
}

echo "== lane 2: kill the worker mid-backfill"
start_server 1
CRASH_ACCOUNT="$(bun apps/server/scripts/perf/connect-fake.ts crash 2>>"$WORK/connect.log" | tail -1)"
wait_for "first backfill pages" "[ \$(messages_of $CRASH_ACCOUNT) -ge 300 ]" 120
kill -9 "$SERVER_PID"
AT_KILL="$(messages_of "$CRASH_ACCOUNT")"
TOKEN_AT_KILL="$(sql "select coalesce(backfill_page_token, '<null>') from google_sync_states where account_id = '$CRASH_ACCOUNT'")"
echo "killed server with $AT_KILL messages stored, backfill_page_token=$TOKEN_AT_KILL"
start_server 2
wait_for "Live after restart" "[ \"\$(status_of $CRASH_ACCOUNT)\" = Live ]" 300
TOTAL="$(messages_of "$CRASH_ACCOUNT")"
DISTINCT="$(sql "select count(distinct provider_message_id) from mail_messages where account_id = '$CRASH_ACCOUNT'")"
echo "after restart: status=$(status_of "$CRASH_ACCOUNT") messages=$TOTAL distinct=$DISTINCT seeded=$SEED"
[ "$TOTAL" = "$DISTINCT" ] && [ "$TOTAL" = "$SEED" ] && echo "lane 2 PASS" || { echo "lane 2 FAIL"; exit 1; }

echo "== perf: backfill headers per minute"
sql "delete from account where provider_id = 'gmail'" >/dev/null
START_MS="$(python3 -c 'import time;print(int(time.time()*1000))')"
RATE_ACCOUNT="$(bun apps/server/scripts/perf/connect-fake.ts rate 2>>"$WORK/connect.log" | tail -1)"
wait_for "rate backfill Live" "[ \"\$(status_of $RATE_ACCOUNT)\" = Live ]" 300
END_MS="$(python3 -c 'import time;print(int(time.time()*1000))')"
RATE_TOTAL="$(messages_of "$RATE_ACCOUNT")"
python3 -c "
seconds = ($END_MS - $START_MS) / 1000
rate = $RATE_TOTAL / (seconds / 60)
print(f'backfill headers={$RATE_TOTAL} seconds={seconds:.1f} headers_per_minute={rate:.0f} budget>=250', 'PASS' if rate >= 250 else 'FAIL')
raise SystemExit(0 if rate >= 250 else 1)
"

echo "== perf: delivery to message.synced over $SENDS sends"
for index in $(seq 1 "$SENDS"); do
  RESPONSE="$(curl -s "127.0.0.1:$CONTROL_PORT/deliver?subject=live-$index")"
  HISTORY_ID="$(echo "$RESPONSE" | python3 -c 'import json,sys;print(json.load(sys.stdin)["historyId"])')"
  aws_local sqs send-message --queue-url "$QUEUE_URL" \
    --message-group-id "$RATE_ACCOUNT" \
    --message-deduplication-id "$RUN-$index" \
    --message-body "{\"_tag\":\"Sync\",\"accountId\":\"$RATE_ACCOUNT\",\"historyId\":\"$HISTORY_ID\"}" >/dev/null
  sleep 1
done
wait_for "all live messages synced" "[ \$(sql \"select count(*) from mail_events e join mail_messages m on m.id = e.payload->>'messageId' where e.type = 'message.synced' and m.subject like 'live-%' and e.account_id = '$RATE_ACCOUNT'\") -ge $SENDS ]" 120
sql "select extract(epoch from e.created_at - m.internal_date) from mail_events e join mail_messages m on m.id = e.payload->>'messageId' where e.type = 'message.synced' and m.subject like 'live-%' and e.account_id = '$RATE_ACCOUNT'" \
  | python3 -c "
import sys
values = sorted(float(line) for line in sys.stdin if line.strip())
p95 = values[min(len(values) - 1, int(0.95 * len(values)))]
print(f'synced latency samples={len(values)} p50={values[len(values)//2]:.2f}s p95={p95:.2f}s max={values[-1]:.2f}s budget<=10s', 'PASS' if p95 <= 10 else 'FAIL')
raise SystemExit(0 if p95 <= 10 else 1)
"
wait_for "all live messages ready" "[ \$(sql \"select count(*) from mail_events e join mail_messages m on m.id = e.payload->>'messageId' where e.type = 'message.ready' and m.subject like 'live-%' and e.account_id = '$RATE_ACCOUNT'\") -ge $SENDS ]" 60
sql "select e.type, count(*) from mail_events e join mail_messages m on m.id = e.payload->>'messageId' where m.subject like 'live-%' and e.account_id = '$RATE_ACCOUNT' group by e.type order by e.type"
