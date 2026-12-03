#!/usr/bin/env bash
set -euo pipefail

if [[ "${1:-}" != "--isolated" ]]; then
  exec env -i PATH="$PATH" HOME="$HOME" UV_CACHE_DIR="$(uv cache dir)" \
    UV_OFFLINE=1 bash "$0" --isolated
fi

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
source "$ROOT/scripts/e2e/services.sh"
trap services_down EXIT
cd "$ROOT"
export E2E_SERVICES=private AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-2
export TRIGGER_HOURLY_RUNS=100 TRIGGER_DAILY_RUNS=100
services_up
psql "$E2E_ADMIN_URL" -Xq -v ON_ERROR_STOP=1 -c "ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements'"
as_postgres_user "$SERVICES_PG_BIN/pg_ctl" -D "$SERVICES_PG_DATA" -w -t 60 restart >/dev/null
bun --no-env-file --preload ./scripts/e2e/offline-guard.mjs \
  ./apps/server/tests/chat/native-slack-benchmark/main.ts
