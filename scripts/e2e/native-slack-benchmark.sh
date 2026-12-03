#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
exec env -i PATH="$PATH" HOME="$HOME" UV_CACHE_DIR="$(uv cache dir)" \
  UV_OFFLINE=1 bash -s -- "$ROOT" <<'BENCHMARK'
set -euo pipefail
cd "$1"
source ./scripts/e2e/services.sh
trap services_down EXIT
export E2E_SERVICES=private AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
export TRIGGER_HOURLY_RUNS=100 TRIGGER_DAILY_RUNS=100
services_up
psql "$E2E_ADMIN_URL" -Xq -v ON_ERROR_STOP=1 -c "ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements'"
as_postgres_user "$SERVICES_PG_BIN/pg_ctl" -D "$SERVICES_PG_DATA" -w -t 60 restart >/dev/null
bun --no-env-file --preload ./scripts/e2e/offline-guard.mjs \
  ./apps/server/tests/chat/native-slack-benchmark/main.ts
BENCHMARK
