#!/usr/bin/env bash
set -euo pipefail

# Rebuilds an app from a signed shell made by electron-builder: swaps in a new app.asar and
# renderer, refreshes the asar integrity hash and re-signs only the outer bundle. The Electron
# frameworks and helpers inside the shell keep their signatures.
shell="$1"
dest="$2"
app="$3"
renderer="$4"
resources="$dest/Contents/Resources"
rm -rf "$dest"
mkdir -p "$(dirname "$dest")"
cp -cR "$shell" "$dest" 2>/dev/null || ditto "$shell" "$dest"
hash=$(node scripts/pack-asar.mjs "$resources/app.asar" "$app")
/usr/libexec/PlistBuddy -c "Set :ElectronAsarIntegrity:Resources/app.asar:hash $hash" "$dest/Contents/Info.plist"
rm -rf "$resources/renderer"
cp -cR "$renderer" "$resources/renderer" 2>/dev/null || ditto "$renderer" "$resources/renderer"
rm -rf "$resources/renderer/dev"
find "$resources/renderer" -name '*.map' -delete
entitlements=$(mktemp)
trap 'rm -f "$entitlements"' EXIT
codesign -d --entitlements - --xml "$shell" >"$entitlements" 2>/dev/null
timestamp=--timestamp=none
if [[ "$CSC_NAME" == "Developer ID Application:"* ]]; then
  timestamp=--timestamp
fi
codesign --force --sign "$CSC_NAME" --options runtime --entitlements "$entitlements" "$timestamp" "$dest"
