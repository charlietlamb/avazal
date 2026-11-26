#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/trace.sh
source scripts/variant.sh "${1:-local}"
sign=()
if [[ "${1:-local}" == release && "$CSC_NAME" == "Developer ID Application:"* ]]; then
  source scripts/apple-signing.sh
  load_apple_signing
  sign=(with_apple_signing)
  options+=(-c.mac.notarize=true)
elif ! security find-identity -v -p codesigning | grep -Fq "\"$CSC_NAME\""; then
  echo "Run bash scripts/setup-local-signing.sh once, or set CSC_NAME to an installed signing identity." >&2
  exit 1
fi
if [[ "$CSC_NAME" == "-" ]]; then
  echo "Ad-hoc signing cannot preserve Keychain trust across updates." >&2
  exit 1
fi
if [[ "${AVAZAL_SKIP_BUILD:-0}" != 1 ]]; then
  span renderer bun run build:renderer
fi
span cli bun run --cwd ../cli build:bin
span "electron-vite:${1:-local}" bun x electron-vite build
span "electron-builder:${1:-local}" ${sign[@]+"${sign[@]}"} bun x electron-builder --mac --config electron-builder.yml \
  -c.mac.identity="${CSC_NAME#Developer ID Application: }" -c.forceCodeSigning=true "${targets[@]}" "${options[@]}"
echo "Built $name.app"
