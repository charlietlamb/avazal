#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCENARIO="${DEMO_SCENARIO:-demo}"

bun run "$ROOT/apps/server/scripts/seed.ts" "$SCENARIO"
if [ "$SCENARIO" = demo ]; then
  bun run "$ROOT/apps/server/scripts/seed-chat.ts" demo
  bun run "$ROOT/apps/server/scripts/seed-demo.ts"
else
  bun run "$ROOT/apps/server/scripts/seed-chat.ts" canonical
fi
