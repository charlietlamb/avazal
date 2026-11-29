#!/usr/bin/env bash
set -euo pipefail

UPDATE="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$(cd "$UPDATE/../.." && pwd)"
WORK="$(mktemp -d)"
OLD=0.9.0
NEW=0.9.1
NEWER=0.9.2
OTHER="$NEW-other"
NAME="Avazal Update QA"
FEED_PORT="${E2E_UPDATE_FEED_PORT:-8765}"
BUILDS="${E2E_UPDATE_BUILDS:-$WORK/builds}"
KEYCHAIN="$WORK/signing.keychain-db"
KEYCHAIN_PASSWORD="update-qa"
read -r -a SEARCH_LIST <<<"$(security list-keychains -d user | tr -d '"' | tr '\n' ' ')"
OTHER_NAME="Avazal Update QA other $$"
export CSC_NAME="Avazal Update QA $$" CSC_KEYCHAIN="$KEYCHAIN"
export E2E_SERVER_PORT="${E2E_SERVER_PORT:-3208}" E2E_WEB_PORT="${E2E_WEB_PORT:-3205}"
export MAIN_VITE_AVAZAL_API_URL="http://127.0.0.1:$E2E_SERVER_PORT"
export MAIN_VITE_AVAZAL_WEB_URL="http://127.0.0.1:$E2E_WEB_PORT"
export MAIN_VITE_AVAZAL_DESKTOP_SCHEME=com.avazal.desktop.dev
export MAIN_VITE_AVAZAL_MOCK_KEYCHAIN=1
export AVAZAL_UPDATE_URL="http://127.0.0.1:$FEED_PORT" AVAZAL_UPDATE_CHANNEL=latest

cleanup() {
  pkill -f "$WORK/" 2>/dev/null || true
  [ -n "${FEED_PID:-}" ] && kill "$FEED_PID" 2>/dev/null || true
  security list-keychains -d user -s "${SEARCH_LIST[@]}"
  security delete-keychain "$KEYCHAIN" 2>/dev/null || true
  for identity in "$CSC_NAME" "$OTHER_NAME"; do
    if [ -f "$WORK/$identity/cert.pem" ]; then
      sudo security remove-trusted-cert -d "$WORK/$identity/cert.pem" 2>/dev/null || true
      sudo security delete-certificate -c "$identity" /Library/Keychains/System.keychain 2>/dev/null || true
    fi
  done
  rm -rf "$WORK" "$HOME/Library/Application Support/$NAME" "$HOME/Library/Caches/com.avazal.desktop.updateqa"*
}
trap cleanup EXIT

throwaway_identity() {
  local dir="$WORK/$1"
  mkdir -p "$dir"
  openssl req -x509 -newkey rsa:3072 -noenc -days 2 -subj "/CN=$1/" \
    -addext 'basicConstraints=critical,CA:TRUE' \
    -addext 'keyUsage=critical,digitalSignature,keyCertSign' \
    -addext 'extendedKeyUsage=codeSigning' \
    -keyout "$dir/key.pem" -out "$dir/cert.pem" 2>/dev/null
  openssl pkcs12 -export -legacy -inkey "$dir/key.pem" -in "$dir/cert.pem" \
    -out "$dir/identity.p12" -passout "pass:$KEYCHAIN_PASSWORD"
  security import "$dir/identity.p12" -k "$KEYCHAIN" -P "$KEYCHAIN_PASSWORD" -T /usr/bin/codesign
  sudo security add-trusted-cert -d -r trustRoot -p codeSign -k /Library/Keychains/System.keychain "$dir/cert.pem"
}

sign_with_throwaway_identities() {
  security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN"
  security set-keychain-settings -lut 7200 "$KEYCHAIN"
  security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN"
  throwaway_identity "$CSC_NAME"
  throwaway_identity "$OTHER_NAME"
  security set-key-partition-list -S apple-tool:,apple: -s -k "$KEYCHAIN_PASSWORD" "$KEYCHAIN" >/dev/null
  security list-keychains -d user -s "$KEYCHAIN" "${SEARCH_LIST[@]}"
}

package() {
  bun x electron-builder --mac --arm64 --config e2e/update/electron-builder.yml \
    -c.mac.identity="$3" -c.forceCodeSigning=true -c.mac.timestamp=none \
    -c.mac.entitlements=scripts/entitlements-local.plist -c.mac.entitlementsInherit=scripts/entitlements-local.plist \
    -c.extraMetadata.version="$2" -c.extraMetadata.productName="$NAME" -c.directories.output="$BUILDS/$1"
}

cd "$DESKTOP"
if [ -z "${E2E_UPDATE_BUILDS:-}" ]; then
  sign_with_throwaway_identities
  bun run build:renderer
  bun run --cwd ../cli build:bin
  bun x electron-vite build
  package "$OLD" "$OLD" "$CSC_NAME"
  package "$NEW" "$NEW" "$CSC_NAME"
  package "$NEWER" "$NEWER" "$CSC_NAME"
  package "$OTHER" "$NEW" "$OTHER_NAME"
fi
bun "$UPDATE/feed.ts" "$BUILDS" "$FEED_PORT" >"${E2E_UPDATE_FEED_LOG:-$WORK/feed.log}" 2>&1 &
FEED_PID=$!
mkdir "$WORK/installed"
E2E_UPDATE_APP="$WORK/installed/$NAME.app" E2E_UPDATE_BUILDS="$BUILDS" E2E_UPDATE_FEED="$AVAZAL_UPDATE_URL" \
  E2E_UPDATE_OLD="$OLD" E2E_UPDATE_NEW="$NEW" E2E_UPDATE_NEWER="$NEWER" E2E_UPDATE_OTHER="$OTHER" \
  bash "$DESKTOP/../web/e2e/stack.sh" node "$DESKTOP/node_modules/@playwright/test/cli.js" test \
  --config "$DESKTOP/e2e/playwright.config.ts" 28-update.spec.ts "$@"
