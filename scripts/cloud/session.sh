#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"
cd "$ROOT"

bun scripts/cloud/secrets.ts
if [ -s .e2e/e2e.env ]; then
  bash scripts/e2e/with-secrets.sh e2e -- bun scripts/e2e/namespace-login.ts
fi

if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export PATH=\"$PATH\"" >>"$CLAUDE_ENV_FILE"
fi
