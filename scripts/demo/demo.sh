#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
source "$ROOT/scripts/e2e/services.sh"
source "$ROOT/scripts/e2e/harness.sh"
source "$ROOT/scripts/e2e/stack-env.sh"

STATE="${DEMO_STATE_DIR:-$ROOT/.e2e/demo}"
DATABASE="${DEMO_DATABASE:-avazal_demo}"
SNAPSHOT="${DATABASE}_snapshot"
QUEUE_PREFIX="$DATABASE"
WEB_HOST=127.0.0.1
WEB_PORT="${DEMO_WEB_PORT:-3040}"
SERVER_PORT="${DEMO_SERVER_PORT:-3041}"
GMAIL_PORT="${DEMO_GMAIL_PORT:-3042}"
GMAIL_CONTROL_PORT="${DEMO_GMAIL_CONTROL_PORT:-3043}"
SLACK_PORT="${DEMO_SLACK_PORT:-3044}"
SLACK_CONTROL_PORT="${DEMO_SLACK_CONTROL_PORT:-3045}"
GITHUB_PORT="${DEMO_GITHUB_PORT:-3046}"
BACKEND=(gmail slack github server)
PROCESSES=("${BACKEND[@]}" web)
CHECKSUM_SKIP="'session', 'verification'"
export PGOPTIONS="-c client_min_messages=warning"

alive() {
  [ -f "$STATE/$1.pid" ] && kill -0 "$(cat "$STATE/$1.pid")" 2>/dev/null
}

tree() {
  local child
  echo "$1"
  for child in $(pgrep -P "$1" 2>/dev/null); do
    tree "$child"
  done
}

stop_processes() {
  local name pids=()
  for name in "$@"; do
    if alive "$name"; then
      pids+=($(tree "$(cat "$STATE/$name.pid")"))
    fi
    rm -f "$STATE/$name.pid"
  done
  [ ${#pids[@]} -gt 0 ] || return 0
  kill -TERM "${pids[@]}" 2>/dev/null || true
  for _ in $(seq 1 20); do
    any_alive "${pids[@]}" || return 0
    sleep 0.1
  done
  kill -KILL "${pids[@]}" 2>/dev/null || true
}

any_alive() {
  local pid
  for pid in "$@"; do
    if kill -0 "$pid" 2>/dev/null; then return 0; fi
  done
  return 1
}

spawn() {
  "start_$1" "$STATE"
  echo $! >"$STATE/$1.pid"
}

start_gmail() { start_gmail_fake "$@"; }
start_slack() { start_slack_fake "$@"; }
start_github() { start_github_fake "$@"; }

start_backend() {
  spawn gmail
  spawn slack
  spawn github
  wait_gmail_fake
  wait_slack_fake
  wait_github_fake
  spawn server
  wait_server
}

save_services() {
  {
    printf 'export E2E_ADMIN_URL=%q LOCALSTACK_URL=%q TEST_DATABASE_URL=%q\n' "$E2E_ADMIN_URL" "$LOCALSTACK_URL" "$TEST_DATABASE_URL"
    printf 'SERVICES_DIR=%q SERVICES_PG_BIN=%q SERVICES_PG_DATA=%q\n' "$SERVICES_DIR" "${SERVICES_PG_BIN:-}" "${SERVICES_PG_DATA:-}"
    printf 'SERVICES_PIDS=(%s)\n' "${SERVICES_PIDS[*]-}"
  } >"$STATE/services.env"
}

load_env() {
  [ -f "$STATE/services.env" ] || { echo "demo is not up; run bun run demo:up" >&2; exit 1; }
  source "$STATE/services.env"
  eval "$(cat "$STATE/aws.env")"
  ADMIN_URL="$E2E_ADMIN_URL"
  DB_URL="${ADMIN_URL%/*}/$DATABASE"
  stack_env
  stack_slack_env
  stack_github_env "$STATE"
  export ANTHROPIC_API_URL="$E2E_GMAIL_CONTROL_URL/anthropic"
}

drop_databases() {
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $DATABASE WITH (FORCE)" >/dev/null
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $SNAPSHOT WITH (FORCE)" >/dev/null
}

seed_snapshot() {
  drop_databases
  psql "$ADMIN_URL" -qc "CREATE DATABASE $DATABASE"
  DATABASE_URL="$DB_URL" bun run db:migrate >"$STATE/migrate.log" 2>&1 \
    || { tail -40 "$STATE/migrate.log" >&2; exit 1; }
  offline bash "$ROOT/scripts/demo/seed.sh" >"$STATE/seed.log" 2>&1 \
    || { tail -40 "$STATE/seed.log" >&2; exit 1; }
  psql "$ADMIN_URL" -qc "CREATE DATABASE $SNAPSHOT TEMPLATE $DATABASE"
}

restore_snapshot() {
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $DATABASE WITH (FORCE)" >/dev/null
  psql "$ADMIN_URL" -qc "CREATE DATABASE $DATABASE TEMPLATE $SNAPSHOT"
}

sqs() {
  curl -sf -m 10 "$LOCALSTACK_URL/" -H "X-Amz-Target: AmazonSQS.$1" \
    -H "Content-Type: application/x-amz-json-1.0" \
    -H "Authorization: AWS4-HMAC-SHA256 Credential=test/20260101/$AWS_REGION/sqs/aws4_request, SignedHeaders=host, Signature=0" \
    -d "$2"
}

create_resources() {
  bun "$ROOT/packages/testing/scripts/aws-resources.ts" create "$QUEUE_PREFIX" >"$STATE/aws.env"
}

recreate_resources() {
  bun "$ROOT/packages/testing/scripts/aws-resources.ts" delete "$QUEUE_PREFIX" >/dev/null
  create_resources
}

recreate_queues() {
  local url
  for url in $(sqs ListQueues "{\"QueueNamePrefix\":\"$QUEUE_PREFIX-\"}" | grep -o 'http[^"]*'); do
    sqs DeleteQueue "{\"QueueUrl\":\"$url\"}" >/dev/null
  done
  create_resources
}

banner() {
  echo "demo ready"
  echo "  web     $E2E_WEB_URL  (click \"Use test org\" to sign in as charlie@avazal.test)"
  echo "  server  $AUTH_SERVER_URL"
  echo "  gmail   $E2E_GMAIL_CONTROL_URL  slack  $E2E_SLACK_CONTROL_URL  github  $E2E_GITHUB_CONTROL_URL"
  echo "  db      ${ADMIN_URL%/*}/$DATABASE  logs  $STATE"
}

cmd_up() {
  if alive server; then
    load_env
    banner
    return
  fi
  ports_free "$WEB_PORT" "$SERVER_PORT" "$GMAIL_PORT" "$GMAIL_CONTROL_PORT" "$SLACK_PORT" "$SLACK_CONTROL_PORT" "$GITHUB_PORT"
  mkdir -p "$STATE"
  cd "$ROOT"
  services_up
  save_services
  recreate_resources
  load_env
  seed_snapshot
  start_backend
  spawn web
  wait_web
  banner
}

cmd_reset() {
  load_env
  cd "$ROOT"
  stop_processes "${BACKEND[@]}"
  if [ "${1:-}" = "--reseed" ]; then
    recreate_resources
    load_env
    seed_snapshot
  fi
  recreate_queues
  load_env
  restore_snapshot
  start_backend
  alive web || { spawn web; wait_web; }
  echo "demo reset to canonical state; sign in again with \"Use test org\""
}

cmd_down() {
  stop_processes "${PROCESSES[@]}"
  if [ -f "$STATE/services.env" ]; then
    load_env
    bun "$ROOT/packages/testing/scripts/aws-resources.ts" delete "$QUEUE_PREFIX" >/dev/null 2>&1 || true
    drop_databases 2>/dev/null || true
    services_down
  fi
  rm -rf "$STATE"
  echo "demo down"
}

cmd_status() {
  local name state
  for name in "${PROCESSES[@]}"; do
    state=stopped
    if alive "$name"; then state="running pid $(cat "$STATE/$name.pid")"; fi
    printf '  %-7s %s\n' "$name" "$state"
  done
  if [ -f "$STATE/services.env" ]; then
    load_env
    printf '  %-7s %s\n' db "$(psql "$ADMIN_URL" -qAtc "SELECT string_agg(datname, ', ') FROM pg_database WHERE datname IN ('$DATABASE', '$SNAPSHOT')")"
    printf '  %-7s %s\n' web "$E2E_WEB_URL"
  fi
}

cmd_checksum() {
  load_env
  local table
  for table in $(psql "$DB_URL" -qAtc "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ($CHECKSUM_SKIP) ORDER BY tablename"); do
    printf '%s %s\n' "$table" "$(psql "$DB_URL" -qAtc "SELECT count(*) || ' ' || coalesce(md5(string_agg(row_text, '|' ORDER BY row_text)), '-') FROM (SELECT t::text AS row_text FROM \"$table\" t) rows")"
  done
}

trap '' HUP
case "${1:-}" in
  up) cmd_up ;;
  reset) cmd_reset "${2:-}" ;;
  down) cmd_down ;;
  status) cmd_status ;;
  checksum) cmd_checksum ;;
  *) echo "usage: demo.sh up|reset [--reseed]|down|status|checksum" >&2; exit 1 ;;
esac
