#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export MAIN_VITE_AVAZAL_API_URL="${AVAZAL_API_URL:-http://127.0.0.1:3003}"
export MAIN_VITE_AVAZAL_WEB_URL="${AVAZAL_WEB_URL:-http://localhost:3005}"
name=Avazal
options=(-c.productName="$name")
case "${1:-local}" in
  local) ;;
  dev)
    name="Avazal Dev"
    options=(-c.appId=com.avazal.desktop.dev -c.productName="$name" -c.extraMetadata.productName="$name" -c.directories.output=release/dev -c.mac.icon=icons/icon-dev.icns)
    ;;
  *) echo "Expected local or dev" >&2; exit 1 ;;
esac
bun run build
bun x electron-builder --mac --dir --config electron-builder.yml \
  -c.mac.identity=- -c.mac.hardenedRuntime=false -c.publish=null "${options[@]}"
echo "Built $name.app"
