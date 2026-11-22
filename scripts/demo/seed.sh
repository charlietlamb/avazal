#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SCENARIO="${DEMO_SCENARIO:-canonical}"

bun run "$ROOT/apps/server/scripts/seed.ts" "$SCENARIO"
bun run "$ROOT/apps/server/scripts/seed-chat.ts" canonical
