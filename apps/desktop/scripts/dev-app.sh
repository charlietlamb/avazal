#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
electron_bin="$(bun -e 'console.log = console.error; process.stdout.write(require("electron"))')"
if [ "$(uname -s)" != Darwin ]; then
  echo "$electron_bin"
  exit 0
fi
source_app="${electron_bin%/Contents/MacOS/*}"
case "${1:-dev}" in
  dev) name="Avazal Dev"; bundle_id="com.avazal.desktop.dev"; app_dir="$PWD/.dev-app"; icon=icon-dev.icns ;;
  qa) name="Avazal QA"; bundle_id="com.avazal.desktop.qa"; app_dir="$PWD/.qa-app"; icon=icon-dev.icns ;;
  demo) name="Avazal Demo"; bundle_id="com.avazal.desktop.demo"; app_dir="$PWD/.demo-app"; icon=icon-demo.icns ;;
  *) echo "Expected dev, qa or demo" >&2; exit 1 ;;
esac
target_app="$app_dir/$name.app"
stamp="$(cat "$source_app/Contents/Info.plist" "icons/$icon" scripts/dev-app.sh | shasum | cut -c1-16)"
stamp_file="$app_dir/stamp"

if [[ ! -f "$stamp_file" || "$(cat "$stamp_file")" != "$stamp" ]]; then
  rm -rf "$target_app"
  mkdir -p "$app_dir"
  ditto "$source_app" "$target_app"
  cp "icons/$icon" "$target_app/Contents/Resources/$icon"
  plist="$target_app/Contents/Info.plist"
  plistbuddy=/usr/libexec/PlistBuddy
  $plistbuddy -c "Set :CFBundleName $name" "$plist"
  $plistbuddy -c "Set :CFBundleDisplayName $name" "$plist"
  $plistbuddy -c "Set :CFBundleIdentifier $bundle_id" "$plist"
  $plistbuddy -c "Set :CFBundleIconFile $icon" "$plist"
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
  if [[ "${1:-dev}" = qa ]]; then
    $plistbuddy -c "Add :LSUIElement bool true" "$plist"
  fi
  codesign --force --deep --sign - "$target_app" 2>/dev/null
  echo "$stamp" >"$stamp_file"
fi

echo "$target_app/Contents/MacOS/$name"
