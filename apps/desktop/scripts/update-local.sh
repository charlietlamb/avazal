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
source scripts/inputs.sh
started=$SECONDS
build="$cache/build"
renderer=../web/.output-desktop/public
mkdir -p "$build"

renderer_key=$({ env | grep -E '^(VITE_|AUTH_SERVER_URL=|AVAZAL_READABLE_BUILD=)' || true; } | sort | inputs_key apps/web packages package.json bun.lock)
main_paths=(apps/desktop/src apps/desktop/electron.vite.config.ts apps/desktop/package.json apps/desktop/tsconfig.json packages package.json bun.lock)
shell_paths=(apps/desktop/electron-builder.yml apps/desktop/package.json apps/desktop/icons apps/desktop/scripts/after-pack.mjs apps/desktop/scripts/entitlements-local.plist apps/desktop/scripts/package-local.sh apps/desktop/scripts/variant.sh bun.lock)
main_key=$(inputs_key "${main_paths[@]}" </dev/null)
shell_key=$(inputs_key "${shell_paths[@]}" </dev/null)

variant_api() { if [[ $1 == dev ]]; then echo "$dev_api_url"; else echo "$prod_api_url"; fi; }
variant_web() { if [[ $1 == dev ]]; then echo "$dev_web_url"; else echo "$prod_web_url"; fi; }

main_build() {
  local kind=$1 key
  (
    AVAZAL_API_URL=$(variant_api "$kind") AVAZAL_WEB_URL=$(variant_web "$kind") source scripts/variant.sh "$kind" 2>/dev/null
    key=$(printf '%s\n' "$main_key" "$CSC_NAME" && env | grep '^MAIN_VITE_' | sort)
    key=$(shasum -a 256 <<<"$key" | cut -d ' ' -f1)
    if [[ -f "$build/$kind/main.key" && "$(cat "$build/$kind/main.key")" == "$key" ]]; then
      exit 0
    fi
    rm -rf "$build/$kind/app" "$build/$kind/main.key"
    bun x electron-vite build --outDir "$build/$kind/app/out" >"$build/$kind.main.log" 2>&1 || { cat "$build/$kind.main.log" >&2; exit 1; }
    printf '%s' "$key" >"$build/$kind/main.key"
  )
}

renderer_build() {
  if [[ -f "$build/renderer.key" && "$(cat "$build/renderer.key")" == "$renderer_key" && -d "$renderer" ]]; then
    return
  fi
  rm -f "$build/renderer.key"
  bun run build:renderer || return 1
  printf '%s' "$renderer_key" >"$build/renderer.key"
}

shell_build() {
  local kind=$1 source key
  key=$(printf '%s\n' "$shell_key" "$CSC_NAME" "$(xcrun actool --version 2>/dev/null)" | shasum -a 256 | cut -d ' ' -f1)
  if [[ -f "$build/$kind/shell.key" && "$(cat "$build/$kind/shell.key")" == "$key" ]]; then
    return
  fi
  rm -rf "$build/$kind/shell" "$build/$kind/shell.key"
  AVAZAL_SKIP_BUILD=1 AVAZAL_API_URL=$(variant_api "$kind") AVAZAL_WEB_URL=$(variant_web "$kind") bash scripts/package-local.sh "$kind" || return 1
  source=release/mac-arm64/Avazal.app
  if [[ $kind == dev ]]; then source="release/dev/mac-arm64/Avazal Dev.app"; fi
  mkdir -p "$build/$kind/shell"
  cp -cR "$source" "$build/$kind/shell/" 2>/dev/null || ditto "$source" "$build/$kind/shell/$(basename "$source")" || return 1
  codesign --verify --deep --strict "$build/$kind/shell/$(basename "$source")" || return 1
  printf '%s' "$key" >"$build/$kind/shell.key"
}

update_app() {
  local kind=$1 shell app key
  shell=$(echo "$build/$kind/shell/"*.app)
  app=$(basename "$shell")
  key=$(cat "$build/renderer.key" "$build/$kind/main.key" "$build/$kind/shell.key" | shasum -a 256 | cut -d ' ' -f1)
  if [[ -d "$applications/$app" && -f "$build/$kind/installed.key" && "$(cat "$build/$kind/installed.key")" == "$key" ]]; then
    echo "$app is already current."
    return
  fi
  rm -f "$build/$kind/installed.key"
  AVAZAL_TRACE_LANE=$2 span "repack:$app" bash scripts/repack-app.sh "$shell" "$build/$kind/$app" "$build/$kind/app" "$renderer" || return 1
  AVAZAL_TRACE_LANE=$2 span "install:$app" bash scripts/install-app.sh "$build/$kind/$app" "$applications" "$cache/local-update-backup" || return 1
  printf '%s' "$key" >"$build/$kind/installed.key"
}

pids=()
if [[ "$dev_api_url" == "http://127.0.0.1:3008" ]]; then
  AVAZAL_TRACE_LANE=4 span local-api bash scripts/local-api.sh & pids+=($!)
fi
AVAZAL_TRACE_LANE=2 span main:local main_build local & pids+=($!)
AVAZAL_TRACE_LANE=3 span main:dev main_build dev & pids+=($!)
span renderer renderer_build
for pid in "${pids[@]}"; do wait "$pid"; done
span shell:local shell_build local
span shell:dev shell_build dev
update_app local 1 & pids=($!)
update_app dev 2 & pids+=($!)
for pid in "${pids[@]}"; do wait "$pid"; done
trace_end
echo "Updated Avazal and Avazal Dev in $((SECONDS - started))s. Session files retained."
echo "Quit and reopen any running app to load the new build. Previous bundles: $cache/local-update-backup"
