#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
electron_bin="$(bun -e 'console.log(require("electron"))')"
source_app="${electron_bin%/Contents/MacOS/*}"
target_app="$PWD/.dev-app/Avazal Dev.app"
stamp="$(cat "$source_app/Contents/Info.plist" icons/icon-dev.icns scripts/dev-app.sh | shasum | cut -c1-16)"
stamp_file="$PWD/.dev-app/stamp"

if [[ ! -f "$stamp_file" || "$(cat "$stamp_file")" != "$stamp" ]]; then
  rm -rf "$target_app"
  mkdir -p "$PWD/.dev-app"
  ditto "$source_app" "$target_app"
  cp icons/icon-dev.icns "$target_app/Contents/Resources/icon-dev.icns"
  plist="$target_app/Contents/Info.plist"
  plistbuddy=/usr/libexec/PlistBuddy
  $plistbuddy -c "Set :CFBundleName Avazal Dev" "$plist"
  $plistbuddy -c "Set :CFBundleDisplayName Avazal Dev" "$plist"
  $plistbuddy -c "Set :CFBundleIdentifier com.avazal.desktop.dev" "$plist"
  $plistbuddy -c "Set :CFBundleIconFile icon-dev.icns" "$plist"
  codesign --force --deep --sign - "$target_app" 2>/dev/null
  echo "$stamp" >"$stamp_file"
fi

echo "$target_app/Contents/MacOS/Electron"
