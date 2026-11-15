#!/usr/bin/env bash
set -euo pipefail

UPDATE="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$(cd "$UPDATE/../.." && pwd)"
WORK="$(mktemp -d)"
OLD=0.9.0
NEW=0.9.1
NAME="Avazal Update QA"
FEED_PORT="${E2E_UPDATE_FEED_PORT:-8765}"
export E2E_SERVER_PORT="${E2E_SERVER_PORT:-3208}" E2E_WEB_PORT="${E2E_WEB_PORT:-3205}"
export CSC_NAME="Avazal Local Development"
export MAIN_VITE_AVAZAL_API_URL="http://127.0.0.1:$E2E_SERVER_PORT"
export MAIN_VITE_AVAZAL_WEB_URL="http://127.0.0.1:$E2E_WEB_PORT"
export MAIN_VITE_AVAZAL_DESKTOP_SCHEME=com.avazal.desktop.dev
export MAIN_VITE_AVAZAL_MOCK_KEYCHAIN=1
export AVAZAL_UPDATE_URL="http://127.0.0.1:$FEED_PORT" AVAZAL_UPDATE_CHANNEL=latest

cleanup() {
  pkill -f "$WORK/" 2>/dev/null || true
  rm -rf "$WORK" "$HOME/Library/Application Support/$NAME" "$HOME/Library/Caches/com.avazal.desktop.updateqa"*
}
trap cleanup EXIT

package() {
  bun x electron-builder --mac --arm64 --config e2e/update/electron-builder.yml \
    -c.mac.identity="$CSC_NAME" -c.forceCodeSigning=true -c.mac.timestamp=none \
    -c.mac.entitlements=scripts/entitlements-local.plist -c.mac.entitlementsInherit=scripts/entitlements-local.plist \
    -c.extraMetadata.version="$1" -c.extraMetadata.productName="$NAME" -c.directories.output="$WORK/$1"
}

cd "$DESKTOP"
bash scripts/setup-local-signing.sh >/dev/null
bun run build:renderer
bun run --cwd ../cli build:bin
bun x electron-vite build
package "$OLD"
package "$NEW"
mkdir "$WORK/installed"
ditto "$WORK/$OLD/mac-arm64/$NAME.app" "$WORK/installed/$NAME.app"
python3 -m http.server "$FEED_PORT" --bind 127.0.0.1 --directory "$WORK/$NEW" >"$WORK/feed.log" 2>&1 &
E2E_UPDATE_APP="$WORK/installed/$NAME.app" E2E_UPDATE_OLD="$OLD" E2E_UPDATE_NEW="$NEW" \
  bash "$DESKTOP/../web/e2e/stack.sh" node "$DESKTOP/node_modules/@playwright/test/cli.js" test \
  --config "$DESKTOP/e2e/playwright.config.ts" 28-update.spec.ts
