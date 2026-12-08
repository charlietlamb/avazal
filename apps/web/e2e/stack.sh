#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
RUN="${E2E_RUN:-e2e$$}"
export NODE_OPTIONS="--import file://$ROOT/scripts/e2e/loopback-hosts.mjs ${NODE_OPTIONS:-}"
source "$ROOT/scripts/e2e/services.sh"
source "$ROOT/scripts/e2e/harness.sh"
source "$ROOT/scripts/e2e/stack-env.sh"
DATABASE="${E2E_DATABASE:-$RUN}"
QUEUE_PREFIX="${E2E_QUEUE_PREFIX:-$RUN}"
SERVER_PORT="${E2E_SERVER_PORT:-$(free_port)}"
WEB_PORT="${E2E_WEB_PORT:-$(free_port)}"
GMAIL_PORT="${E2E_GMAIL_PORT:-$(free_port)}"
GMAIL_CONTROL_PORT="${E2E_GMAIL_CONTROL_PORT:-$(free_port)}"
AUTUMN_PORT="${E2E_AUTUMN_PORT:-$(free_port)}"
SLACK_PORT="${E2E_SLACK_PORT:-}"
GITHUB_PORT="${E2E_GITHUB_PORT:-}"
LINEAR_PORT="${E2E_LINEAR_PORT:-}"
SLACK_CONTROL_PORT="${E2E_SLACK_CONTROL_PORT:-$((${SLACK_PORT:-0} + 1))}"
WEB_HOST="${E2E_WEB_HOST:-www.localhost}"
API_HOST=api.localhost
WORK="$(mktemp -d)"
PIDS=()

cleanup() {
  local code=$?
  if [ "$code" -ne 0 ]; then
    tail_logs "$WORK" 40 migrate autumn seed-chat gmail slack github linear server web
  fi
  stop_pids ${PIDS[@]+"${PIDS[@]}"}
  if [ -n "${LOCALSTACK_URL:-}" ]; then
    bun "$ROOT/packages/testing/scripts/aws-resources.ts" delete "$QUEUE_PREFIX" >/dev/null 2>&1 || true
  fi
  if [ -z "${E2E_KEEP_DB:-}" ] && [ -n "${ADMIN_URL:-}" ]; then
    psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $DATABASE WITH (FORCE)" >/dev/null 2>&1 || true
  fi
  if [ -n "${E2E_LOG_DIR:-}" ]; then
    mkdir -p "$E2E_LOG_DIR" && cp "$WORK"/*.log "$E2E_LOG_DIR"/ 2>/dev/null || true
  fi
  services_down
  rm -rf "$WORK"
}
trap cleanup EXIT

ports_free "$SERVER_PORT" "$WEB_PORT" "$GMAIL_PORT" "$GMAIL_CONTROL_PORT" "$AUTUMN_PORT" \
  ${SLACK_PORT:+"$SLACK_PORT" "$SLACK_CONTROL_PORT"} ${GITHUB_PORT:+"$GITHUB_PORT"} ${LINEAR_PORT:+"$LINEAR_PORT"}

cd "$ROOT"
services_up
ADMIN_URL="$E2E_ADMIN_URL"
DB_URL="${ADMIN_URL%/*}/$DATABASE"
if [ -z "${E2E_KEEP_DB:-}" ]; then
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS $DATABASE WITH (FORCE)" >/dev/null
fi
if [ -z "$(psql "$ADMIN_URL" -qAtc "SELECT 1 FROM pg_database WHERE datname = '$DATABASE'")" ]; then
  psql "$ADMIN_URL" -qc "CREATE DATABASE $DATABASE"
fi
DATABASE_URL="$DB_URL" bun run db:migrate >"$WORK/migrate.log" 2>&1
DATABASE_URL="$DB_URL" bun --cwd packages/ledger db:migrate >>"$WORK/migrate.log" 2>&1

eval "$(bun "$ROOT/packages/testing/scripts/aws-resources.ts" create "$QUEUE_PREFIX")"
stack_env
if [ "${E2E_CODEX_APPROVALS:-}" = 1 ]; then
  export OPENAI_API_URL="http://127.0.0.1:$(free_port)/v1"
  export API_ORIGIN="$AUTH_SERVER_URL"
fi
stack_ledger_env
stack_autumn_env
start_autumn_fake "$WORK"
PIDS+=($!)
wait_autumn_fake

offline bun run apps/server/scripts/seed-chat.ts canonical >"$WORK/seed-chat.log" 2>&1

start_gmail_fake "$WORK"
PIDS+=($!)
wait_gmail_fake

if [ -n "$SLACK_PORT" ]; then
  stack_slack_env
  start_slack_fake "$WORK"
  PIDS+=($!)
  wait_slack_fake
fi

if [ -n "$GITHUB_PORT" ]; then
  stack_github_env "$WORK"
  psql "$DB_URL" -v ON_ERROR_STOP=1 -qc "INSERT INTO github_installation (id, organization_id, repository_ids) SELECT '42', id, '[\"77\"]'::jsonb FROM organization WHERE slug = 'avazal-test' ON CONFLICT (id) DO NOTHING;"
  psql "$DB_URL" -v ON_ERROR_STOP=1 -qc "UPDATE organization SET automatic_work_completion = true WHERE slug = 'avazal-test';"
  start_github_fake "$WORK"
  PIDS+=($!)
  wait_github_fake
fi

if [ -n "$LINEAR_PORT" ]; then
  stack_linear_env
  start_linear_fake "$WORK"
  PIDS+=($!)
  wait_linear_fake
fi

start_server "$WORK"
PIDS+=($!)
wait_server

wait_ledger_api

start_web "$WORK"
PIDS+=($!)
wait_web

echo "stack ready web=$E2E_WEB_URL server=$AUTH_SERVER_URL ledger=$LEDGER_API_URL db=$DATABASE"
"$@"
