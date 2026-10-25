#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export MAIN_VITE_AVAZAL_API_URL="${AVAZAL_API_URL:-http://127.0.0.1:3003}"
export MAIN_VITE_AVAZAL_WEB_URL="${AVAZAL_WEB_URL:-http://localhost:3005}"
bun run build
bun x electron-builder --mac --dir --config electron-builder.yml \
  -c.mac.identity=- -c.mac.hardenedRuntime=false -c.publish=null
echo "Built release/mac-$(uname -m | sed 's/x86_64/x64/')/Avazal.app"
