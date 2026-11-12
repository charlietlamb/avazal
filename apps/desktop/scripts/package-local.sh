#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/trace.sh
export MAIN_VITE_AVAZAL_API_URL="${AVAZAL_API_URL:-http://127.0.0.1:3008}"
export MAIN_VITE_AVAZAL_WEB_URL="${AVAZAL_WEB_URL:-http://localhost:3005}"
name=Avazal
options=(-c.productName="$name")
targets=(--dir -c.publish=null)
default_identity="Avazal Local Development"
case "${1:-local}" in
  local) ;;
  release)
    : "${AVAZAL_VERSION:?Set AVAZAL_VERSION}"
    default_identity="Avazal Release"
    targets=(-c.directories.output=release/publish '-c.mac.artifactName=${productName}-${version}-${arch}-mac.${ext}' -c.extraMetadata.version="$AVAZAL_VERSION" -c.publish.url="$AVAZAL_UPDATE_URL" -c.publish.channel=latest)
    ;;
  dev)
    name="Avazal Dev"
    export MAIN_VITE_AVAZAL_DESKTOP_SCHEME=com.avazal.desktop.dev
    options=(-c.appId=com.avazal.desktop.dev -c.productName="$name" -c.extraMetadata.productName="$name" -c.directories.output=release/dev -c.mac.icon=icons/icon-dev.icns)
    ;;
  *) echo "Expected local, dev or release" >&2; exit 1 ;;
esac
export CSC_NAME="${CSC_NAME:-$default_identity}"
if ! security find-identity -v -p codesigning | grep -Fq "\"$CSC_NAME\""; then
  echo "Run bash scripts/setup-local-signing.sh once, or set CSC_NAME to an installed signing identity." >&2
  exit 1
fi
if [[ "$CSC_NAME" == "-" ]]; then
  echo "Ad-hoc signing cannot preserve Keychain trust across updates." >&2
  exit 1
fi
if [[ "$CSC_NAME" != "Developer ID Application:"* ]]; then
  export MAIN_VITE_AVAZAL_MOCK_KEYCHAIN=1
  options+=('-c.mac.signIgnore=\.(pak|woff2?|ttf|otf|png|jpe?g|webp|icns|car)$' -c.mac.timestamp=none -c.mac.entitlements=scripts/entitlements-local.plist -c.mac.entitlementsInherit=scripts/entitlements-local.plist)
fi
actool=$(xcrun actool --version 2>/dev/null | sed -n '/short-bundle-version/{n;s/.*<string>\([0-9]*\).*/\1/p;}')
if [[ "${1:-local}" == local && "${actool:-0}" -lt 26 ]]; then
  echo "Xcode ${actool:-?} cannot compile icons/icon.icon; packaging with icons/icon-legacy.icns." >&2
  options+=(-c.mac.icon=icons/icon-legacy.icns)
fi
if [[ "${AVAZAL_SKIP_BUILD:-0}" != 1 ]]; then
  span renderer bun run build:renderer
fi
span "electron-vite:${1:-local}" bun x electron-vite build
span "electron-builder:${1:-local}" bun x electron-builder --mac --config electron-builder.yml \
  -c.mac.identity="$CSC_NAME" -c.forceCodeSigning=true "${targets[@]}" "${options[@]}"
echo "Built $name.app"
