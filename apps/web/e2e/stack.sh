#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
RUN="${E2E_RUN:-e2e$$}"
source "$ROOT/scripts/e2e/services.sh"
source "$ROOT/scripts/e2e/harness.sh"
source "$ROOT/scripts/e2e/stack-env.sh"
DATABASE="${E2E_DATABASE:-$RUN}"
QUEUE_PREFIX="${E2E_QUEUE_PREFIX:-$RUN}"
SERVER_PORT="${E2E_SERVER_PORT:-$(free_port)}"
WEB_PORT="${E2E_WEB_PORT:-$(free_port)}"
GMAIL_PORT="${E2E_GMAIL_PORT:-$(free_port)}"
GMAIL_CONTROL_PORT="${E2E_GMAIL_CONTROL_PORT:-$(free_port)}"
SLACK_PORT="${E2E_SLACK_PORT:-}"
GITHUB_PORT="${E2E_GITHUB_PORT:-}"
SLACK_CONTROL_PORT="${E2E_SLACK_CONTROL_PORT:-$((${SLACK_PORT:-0} + 1))}"
WEB_HOST="${E2E_WEB_HOST:-127.0.0.1}"
WORK="$(mktemp -d)"
PIDS=()

cleanup() {
  local code=$?
  if [ "$code" -ne 0 ]; then
    tail_logs "$WORK" 40 migrate seed-chat gmail slack github server web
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

ports_free "$SERVER_PORT" "$WEB_PORT" "$GMAIL_PORT" "$GMAIL_CONTROL_PORT" \
  ${SLACK_PORT:+"$SLACK_PORT" "$SLACK_CONTROL_PORT"} ${GITHUB_PORT:+"$GITHUB_PORT"}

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

eval "$(bun "$ROOT/packages/testing/scripts/aws-resources.ts" create "$QUEUE_PREFIX")"
stack_env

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
  export GITHUB_API_ORIGIN="http://127.0.0.1:$GITHUB_PORT"
  export E2E_GITHUB_CONTROL_URL="$GITHUB_API_ORIGIN"
  export E2E_GITHUB_WEBHOOK_URL="http://127.0.0.1:$SERVER_PORT/webhooks/github/events"
  export GITHUB_APP_ID=99 GITHUB_APP_SLUG=e2e-app
  export GITHUB_WEBHOOK_SECRET=e2e-github-webhook-secret
  GITHUB_APP_PRIVATE_KEY="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>"$WORK/github-key.log")"
  export GITHUB_APP_PRIVATE_KEY
  psql "$DB_URL" -v ON_ERROR_STOP=1 -qc "INSERT INTO github_installation (id, organization_id, github_owner_id, repository_ids, bound_at) SELECT '42', id, '1', '[\"77\"]'::jsonb, now() FROM organization WHERE slug = 'avazal-test' ON CONFLICT (id) DO NOTHING;"
  psql "$DB_URL" -v ON_ERROR_STOP=1 -qc "UPDATE organization SET automatic_work_completion = true WHERE slug = 'avazal-test';"
  offline bun run --cwd apps/server e2e:stack-github "$GITHUB_PORT" >"$WORK/github.log" 2>&1 &
  PIDS+=($!)
  wait_for "github fake" "curl -sf -m 10 $E2E_GITHUB_CONTROL_URL/healthz >/dev/null" 30
fi

start_server "$WORK"
PIDS+=($!)
wait_server

start_web "$WORK"
PIDS+=($!)
wait_web

echo "stack ready web=$E2E_WEB_URL server=$AUTH_SERVER_URL db=$DATABASE"
"$@"
