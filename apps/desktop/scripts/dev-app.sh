#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
electron_bin="$(bun -e 'console.log(require("electron"))')"
source_app="${electron_bin%/Contents/MacOS/*}"
name="Avazal Dev"
target_app="$PWD/.dev-app/$name.app"
stamp="$(cat "$source_app/Contents/Info.plist" icons/icon-dev.icns scripts/dev-app.sh | shasum | cut -c1-16)"
stamp_file="$PWD/.dev-app/stamp"

if [[ ! -f "$stamp_file" || "$(cat "$stamp_file")" != "$stamp" ]]; then
  rm -rf "$target_app"
  mkdir -p "$PWD/.dev-app"
  ditto "$source_app" "$target_app"
  cp icons/icon-dev.icns "$target_app/Contents/Resources/icon-dev.icns"
  plist="$target_app/Contents/Info.plist"
  plistbuddy=/usr/libexec/PlistBuddy
  $plistbuddy -c "Set :CFBundleName $name" "$plist"
  $plistbuddy -c "Set :CFBundleDisplayName $name" "$plist"
  $plistbuddy -c "Set :CFBundleIdentifier com.avazal.desktop.dev" "$plist"
  $plistbuddy -c "Set :CFBundleIconFile icon-dev.icns" "$plist"
  $plistbuddy -c "Set :CFBundleExecutable $name" "$plist"
  mv "$target_app/Contents/MacOS/Electron" "$target_app/Contents/MacOS/$name"
  for helper in "$target_app/Contents/Frameworks/Electron Helper"*.app; do
    old_name="$(basename "$helper" .app)"
    new_name="$name${old_name#Electron}"
    mv "$helper/Contents/MacOS/$old_name" "$helper/Contents/MacOS/$new_name"
    for key in CFBundleExecutable CFBundleName CFBundleDisplayName; do
      $plistbuddy -c "Set :$key $new_name" "$helper/Contents/Info.plist" 2>/dev/null || true
    done
    mv "$helper" "$target_app/Contents/Frameworks/$new_name.app"
  done
  codesign --force --deep --sign - "$target_app" 2>/dev/null
  echo "$stamp" >"$stamp_file"
fi

echo "$target_app/Contents/MacOS/$name"
