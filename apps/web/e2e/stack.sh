#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
RUN="${E2E_RUN:-e2e$$}"
source "$ROOT/scripts/e2e/services.sh"
source "$ROOT/scripts/e2e/harness.sh"
DATABASE="${E2E_DATABASE:-$RUN}"
QUEUE_PREFIX="${E2E_QUEUE_PREFIX:-$RUN}"
SERVER_PORT="${E2E_SERVER_PORT:-$(free_port)}"
WEB_PORT="${E2E_WEB_PORT:-$(free_port)}"
GMAIL_PORT="${E2E_GMAIL_PORT:-$(free_port)}"
GMAIL_CONTROL_PORT="${E2E_GMAIL_CONTROL_PORT:-$(free_port)}"
SLACK_PORT="${E2E_SLACK_PORT:-}"
GITHUB_PORT="${E2E_GITHUB_PORT:-}"
SLACK_CONTROL_PORT="${E2E_SLACK_CONTROL_PORT:-$((${SLACK_PORT:-0} + 1))}"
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

GUARD="$ROOT/scripts/e2e/offline-guard.mjs"
OFFLINE_ENV=()
if [ "${E2E_OFFLINE:-1}" = 1 ]; then
  OFFLINE_ENV=("BUN_OPTIONS=--preload=$GUARD ${BUN_OPTIONS:-}" "NODE_OPTIONS=--import file://$GUARD ${NODE_OPTIONS:-}")
fi
offline() {
  env ${OFFLINE_ENV[@]+"${OFFLINE_ENV[@]}"} "$@"
}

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

AWS_ENV="$(bun "$ROOT/packages/testing/scripts/aws-resources.ts" create "$QUEUE_PREFIX")"
eval "$AWS_ENV"
LOCALSTACK="$LOCALSTACK_URL"

export DATABASE_URL="$DB_URL"
export BETTER_AUTH_SECRET="e2e-secret-e2e-secret-e2e-secret-e2e"
WEB_HOST="${E2E_WEB_HOST:-127.0.0.1}"
export BETTER_AUTH_URL="http://$WEB_HOST:$WEB_PORT"
export AUTH_SERVER_URL="http://127.0.0.1:$SERVER_PORT"
export AUTH_TRUSTED_ORIGINS="http://$WEB_HOST:$WEB_PORT"
export GOOGLE_CLIENT_ID=e2e GOOGLE_CLIENT_SECRET=e2e
export ANTHROPIC_API_KEY=e2e-unused TYPESAFE_API_KEY=e2e-unused
export TYPESAFE_API_URL="http://127.0.0.1:$GMAIL_CONTROL_PORT/jev/v1/systemone"
export GMAIL_PUBSUB_TOPIC=projects/e2e/topics/gmail
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
export AWS_ENDPOINT_URL_SQS="$LOCALSTACK" MAIL_QUEUE_URL AI_QUEUE_URL
export AI_BACKFILL_QUEUE_URL OUTBOX_QUEUE_URL
export AWS_ENDPOINT_URL_S3="$LOCALSTACK" ATTACHMENTS_BUCKET
export DATA_KMS_KEY_ID AWS_ENDPOINT_URL_KMS="$LOCALSTACK"
export MAIL_QUEUE_WAIT_SECONDS=1 OUTBOX_QUEUE_WAIT_SECONDS=1 AI_QUEUE_WAIT_SECONDS=1
export MAIL_UNDO_SECONDS="${E2E_UNDO_SECONDS:-5}"
export MAIL_SEND_RETRY_BASE="${E2E_SEND_RETRY_BASE:-2 seconds}"
export RAMP_START_PER_DAY="${E2E_RAMP_PER_DAY:-3}" RAMP_WORKDAY_START_HOUR=0
export WORKER_ENABLED=true MAIL_LOCAL_SCHEDULES=false DEV_SANDBOX=true
export AGENTS_SCRIPTED_HARNESS=true
export VITE_WEB_TABS="${VITE_WEB_TABS:-true}"
export SLACK_REDIRECT_URL="${SLACK_REDIRECT_URL:-}"
export CHAT_MEMBERSHIP_CHECK_EVERY="${E2E_MEMBERSHIP_CHECK_EVERY:-15 seconds}"
export HOST=127.0.0.1 PORT="$SERVER_PORT"
export E2E_WEB_URL="http://$WEB_HOST:$WEB_PORT"
GMAIL_URL="http://127.0.0.1:$GMAIL_PORT"
export GMAIL_API_URL="$GMAIL_URL" GMAIL_TOKEN_URL="$GMAIL_URL/token"
export GOOGLE_REVOKE_URL="$GMAIL_URL/revoke"
export GMAIL_AUTHORIZATION_URL="$GMAIL_URL/o/oauth2/v2/auth"
export GMAIL_USERINFO_URL="$GMAIL_URL/userinfo"
export GOOGLE_CALENDAR_API_URL="$GMAIL_URL"
export GOOGLE_CALENDAR_WEBHOOK_URL="http://127.0.0.1:$SERVER_PORT/webhooks/calendar"
export E2E_GMAIL_CONTROL_URL="http://127.0.0.1:$GMAIL_CONTROL_PORT"

offline bun run apps/server/scripts/seed-chat.ts canonical >"$WORK/seed-chat.log" 2>&1

GOOGLE_FAKE_LOG_REQUESTS=true offline bun run apps/server/scripts/e2e/stack-gmail-fake.ts "$GMAIL_PORT" "$GMAIL_CONTROL_PORT" >"$WORK/gmail.log" 2>&1 &
PIDS+=($!)
wait_for "gmail fake" "curl -sf -m 10 $E2E_GMAIL_CONTROL_URL/healthz >/dev/null" 30

if [ -n "$SLACK_PORT" ]; then
  export SLACK_SIGNING_SECRET=e2e-slack-signing-secret
  export SLACK_APP_LISTED=true
  export SLACK_EVENTS_URL="http://127.0.0.1:$SERVER_PORT/webhooks/slack/events"
  offline bun run apps/server/scripts/e2e/stack-slack-fake.ts "$SLACK_PORT" "$SLACK_CONTROL_PORT" >"$WORK/slack.log" 2>&1 &
  PIDS+=($!)
  SLACK_URL="http://127.0.0.1:$SLACK_PORT"
  export SLACK_CLIENT_ID=fake-client-id SLACK_CLIENT_SECRET=fake-client-secret
  export SLACK_API_URL="$SLACK_URL/api" SLACK_TOKEN_URL="$SLACK_URL/api/oauth.v2.access"
  export SLACK_AUTHORIZATION_URL="$SLACK_URL/oauth/v2/authorize"
  export E2E_SLACK_CONTROL_URL="http://127.0.0.1:$SLACK_CONTROL_PORT"
  wait_for "slack fake" "curl -sf -m 10 $E2E_SLACK_CONTROL_URL/healthz >/dev/null" 30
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

offline bun run apps/server/src/server.ts >"$WORK/server.log" 2>&1 &
PIDS+=($!)
wait_for "server" "curl -sf -m 10 http://127.0.0.1:$SERVER_PORT/healthz >/dev/null" 60

if [ "${E2E_WEB_MODE:-dev}" = "production" ]; then
  (cd apps/web && bun x vite build >"$WORK/build.log" 2>&1)
  # Production runs the build on Node; Bun never emits "close" on a node:http response, so proxied event streams would leak.
  WEB_RUNTIME="$(command -v node || command -v bun)"
  (cd apps/web && HOST=127.0.0.1 PORT="$WEB_PORT" exec env ${OFFLINE_ENV[@]+"${OFFLINE_ENV[@]}"} "$WEB_RUNTIME" .output/server/index.mjs >"$WORK/web.log" 2>&1) &
else
  (cd apps/web && PORT="$WEB_PORT" exec env ${OFFLINE_ENV[@]+"${OFFLINE_ENV[@]}"} bun x vite dev --host 127.0.0.1 --port "$WEB_PORT" --strictPort >"$WORK/web.log" 2>&1) &
fi
PIDS+=($!)
wait_for "web" "curl -sf -m 10 $E2E_WEB_URL/ >/dev/null" 120

echo "stack ready web=$E2E_WEB_URL server=$AUTH_SERVER_URL db=$DATABASE"
"$@"
