#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCENARIO="${DEMO_SCENARIO:-demo}"

bun run "$ROOT/apps/server/scripts/seed.ts" "$SCENARIO"
bun run "$ROOT/apps/server/scripts/seed-chat.ts" canonical
if [ "$SCENARIO" = demo ]; then
  bun run "$ROOT/apps/server/scripts/seed-demo.ts"
fi
