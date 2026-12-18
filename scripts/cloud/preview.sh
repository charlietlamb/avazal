#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

export NODE_ENV=development AVAZAL_PREVIEW=true
export E2E_SERVICES=private E2E_OFFLINE=1 E2E_WEB_MODE=dev
export E2E_WEB_PORT="${PORT:-3000}" E2E_WEB_HOST=127.0.0.1 E2E_WEB_BIND_HOST=0.0.0.0
export E2E_SLACK_PORT="${E2E_SLACK_PORT:-3091}"
export E2E_GITHUB_PORT="${E2E_GITHUB_PORT:-3093}"
export E2E_LOG_DIR="$ROOT/.e2e/preview/logs"
unset E2E_ADMIN_URL LOCALSTACK_URL E2E_DATABASE E2E_RUN E2E_KEEP_DB
exec bun run stack
