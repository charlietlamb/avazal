#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/trace.sh
if [[ -z "${CSC_NAME:-}" ]]; then
  identities=$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application:.*\)".*/\1/p')
  if [[ -n "$identities" && "$identities" != *$'\n'* ]]; then
    export CSC_NAME="$identities"
  else
    export CSC_NAME="Avazal Local Development"
  fi
fi
if [[ "$CSC_NAME" == "Avazal Local Development" ]]; then
  echo "Self-signed build: session data is kept out of the macOS Keychain so updates don't ask for approval. Use CSC_NAME with an Apple-issued identity to keep it in the Keychain." >&2
fi
if ! security find-identity -v -p codesigning | grep -Fq "\"$CSC_NAME\""; then
  echo "Run bash apps/desktop/scripts/setup-local-signing.sh once from the repository root." >&2
  exit 1
fi
dev_api_url="${AVAZAL_API_URL:-http://127.0.0.1:3008}"
dev_web_url="${AVAZAL_WEB_URL:-http://localhost:3005}"
prod_api_url="${AVAZAL_PROD_API_URL:-https://api.avazal.com}"
prod_web_url="${AVAZAL_PROD_WEB_URL:-https://www.avazal.com}"
applications="${AVAZAL_APPLICATIONS_DIR:-/Applications}"
cache="${AVAZAL_CACHE_DIR:-$HOME/Library/Caches/Avazal}"
lock="$cache/local-update.lock"
mkdir -p "$(dirname "$lock")"
if ! mkdir "$lock" 2>/dev/null; then
  echo "Another local update is running. If it was interrupted, remove $lock." >&2
  exit 1
fi
trap 'rmdir "$lock"' EXIT
trace_begin "$cache/traces"
started=$SECONDS
if [[ "$dev_api_url" == "http://127.0.0.1:3008" ]]; then
  span local-api bash scripts/local-api.sh
fi
span renderer bun run build:renderer
span main bun x electron-vite build
AVAZAL_SKIP_BUILD=1 AVAZAL_API_URL="$prod_api_url" AVAZAL_WEB_URL="$prod_web_url" span package:local bash scripts/package-local.sh local
AVAZAL_SKIP_BUILD=1 AVAZAL_API_URL="$dev_api_url" AVAZAL_WEB_URL="$dev_web_url" span package:dev bash scripts/package-local.sh dev

sources=("release/mac-arm64/Avazal.app" "release/dev/mac-arm64/Avazal Dev.app")
for source in "${sources[@]}"; do
  span "verify:$(basename "$source")" codesign --verify --deep --strict "$source"
done
backup="$cache/local-update-backup"
for source in "${sources[@]}"; do
  span "install:$(basename "$source")" bash scripts/install-app.sh "$source" "$applications" "$backup"
done
trace_end
echo "Updated Avazal and Avazal Dev in $((SECONDS - started))s. Session files retained."
echo "Quit and reopen any running app to load the new build. Previous bundles: $backup"
