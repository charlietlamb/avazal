#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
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
export MAIN_VITE_AVAZAL_API_URL="${AVAZAL_API_URL:-http://127.0.0.1:3008}"
export MAIN_VITE_AVAZAL_WEB_URL="${AVAZAL_WEB_URL:-http://localhost:3005}"
lock="$HOME/Library/Caches/Avazal/local-update.lock"
mkdir -p "$(dirname "$lock")"
if ! mkdir "$lock" 2>/dev/null; then
  echo "Another local update is running. If it was interrupted, remove $lock." >&2
  exit 1
fi
trap 'rmdir "$lock"' EXIT
started=$SECONDS
if [[ "$MAIN_VITE_AVAZAL_API_URL" == "http://127.0.0.1:3008" ]]; then
  bash scripts/local-api.sh
fi
bun run build
AVAZAL_SKIP_BUILD=1 bash scripts/package-local.sh local
AVAZAL_SKIP_BUILD=1 bash scripts/package-local.sh dev

sources=("release/mac-arm64/Avazal.app" "release/dev/mac-arm64/Avazal Dev.app")
for source in "${sources[@]}"; do
  codesign --verify --deep --strict "$source"
done
backup="$HOME/Library/Caches/Avazal/local-update-backup"
mkdir -p "$backup"
for source in "${sources[@]}"; do
  name=$(basename "$source")
  stage=$(mktemp -d /Applications/.avazal-update.XXXXXX)
  ditto "$source" "$stage/$name"
  codesign --verify --deep --strict "$stage/$name"
  if [[ -d "/Applications/$name" ]]; then
    rm -rf "$backup/$name"
    mv "/Applications/$name" "$backup/$name"
  fi
  if ! mv "$stage/$name" "/Applications/$name"; then
    mv "$backup/$name" "/Applications/$name"
    exit 1
  fi
  rmdir "$stage"
done
echo "Updated Avazal and Avazal Dev in $((SECONDS - started))s. Session files retained."
echo "Quit and reopen any running app to load the new build. Previous bundles: $backup"
