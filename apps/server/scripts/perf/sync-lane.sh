#!/usr/bin/env bash
set -euo pipefail

CONTROL_PORT=4591
SERVER_PORT=3917
source "$(dirname "$0")/lane-env.sh"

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
