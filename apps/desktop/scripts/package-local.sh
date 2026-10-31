#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export MAIN_VITE_AVAZAL_API_URL="${AVAZAL_API_URL:-http://127.0.0.1:3008}"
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
export CSC_NAME="${CSC_NAME:-Avazal Local Development}"
if ! security find-identity -v -p codesigning | grep -Fq "\"$CSC_NAME\""; then
  echo "Run bash scripts/setup-local-signing.sh once, or set CSC_NAME to an installed signing identity." >&2
  exit 1
fi
if [[ "$CSC_NAME" == "-" ]]; then
  echo "Ad-hoc signing cannot preserve Keychain trust across updates." >&2
  exit 1
fi
if [[ "$CSC_NAME" == "Avazal Local Development" ]]; then
  export MAIN_VITE_AVAZAL_MOCK_KEYCHAIN=1
  options+=('-c.mac.signIgnore=\.(pak|woff2?|ttf|otf|png|jpe?g|webp|icns|car)$' -c.mac.timestamp=none -c.mac.entitlements=scripts/entitlements-local.plist -c.mac.entitlementsInherit=scripts/entitlements-local.plist)
fi
if [[ "${AVAZAL_SKIP_BUILD:-0}" != 1 ]]; then
  bun run build:renderer
fi
bun x electron-vite build
bun x electron-builder --mac --dir --config electron-builder.yml \
  -c.mac.identity="$CSC_NAME" -c.forceCodeSigning=true -c.publish=null "${options[@]}"
echo "Built $name.app"
