#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
# shellcheck source=apps/desktop/scripts/local-install.sh
source scripts/local-install.sh
select_identity
dev_api_url="${AVAZAL_API_URL:-http://127.0.0.1:3008}"
dev_web_url="${AVAZAL_WEB_URL:-http://localhost:3005}"
prod_api_url="${AVAZAL_PROD_API_URL:-https://api.avazal.com}"
prod_web_url="${AVAZAL_PROD_WEB_URL:-https://www.avazal.com}"
take_lock
started=$SECONDS
if [[ "$dev_api_url" == "http://127.0.0.1:3008" ]]; then
  bash scripts/local-api.sh
fi
bun run build
AVAZAL_SKIP_BUILD=1 AVAZAL_API_URL="$prod_api_url" AVAZAL_WEB_URL="$prod_web_url" bash scripts/package-local.sh local
AVAZAL_SKIP_BUILD=1 AVAZAL_API_URL="$dev_api_url" AVAZAL_WEB_URL="$dev_web_url" bash scripts/package-local.sh dev

sources=("release/mac-arm64/Avazal.app" "release/dev/mac-arm64/Avazal Dev.app")
for source in "${sources[@]}"; do
  codesign --verify --deep --strict "$source"
done
for source in "${sources[@]}"; do
  install_app "$source"
done
rm -f "$branch_state/built"
echo "Updated Avazal and Avazal Dev in $((SECONDS - started))s. Session files retained."
echo "Quit and reopen any running app to load the new build. Previous bundles: $backup"
