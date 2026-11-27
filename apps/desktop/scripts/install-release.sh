#!/usr/bin/env bash
set -euo pipefail

# shellcheck source=apps/desktop/scripts/local-install.sh
source "$(dirname "$0")/local-install.sh"
feed="${AVAZAL_UPDATE_URL:-https://downloads.avazal.com/mac}"
team=CDLJ22ULYQ
app="$applications/Avazal.app"
binary="$app/Contents/MacOS/Avazal"
user_data="$HOME/Library/Application Support/Avazal"
arch=$([[ $(uname -m) == arm64 ]] && echo arm64 || echo x64)

release_signed() {
  [[ $(codesign -dv "$1" 2>&1) == *$'\n'"TeamIdentifier=$team"$'\n'* ]]
}

if lsappinfo info -only bundleid "$(lsappinfo front)" | grep -q '"com.avazal.desktop"'; then
  echo "Avazal is in front. Switch to another app or quit Avazal, then rerun." >&2
  exit 1
fi

work=$(mktemp -d)
mount="$work/mount"
trap 'hdiutil detach -quiet "$mount" 2>/dev/null || true; rm -rf "$work"' EXIT
echo "Downloading $feed/Avazal-$arch.dmg"
curl -fsSL -o "$work/Avazal.dmg" "$feed/Avazal-$arch.dmg"
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$mount" "$work/Avazal.dmg"
download="$mount/Avazal.app"
codesign --verify --deep --strict "$download"
spctl --assess --type execute "$download"
release_signed "$download" || { echo "Downloaded Avazal is not signed by team $team." >&2; exit 1; }
version=$(defaults read "$download/Contents/Info" CFBundleShortVersionString)

running=$(pgrep -qf "^$binary" && echo 1 || true)
if [[ -n $running ]]; then
  pkill -TERM -f "^$binary"
  while pgrep -qf "^$binary"; do sleep 0.5; done
fi

if [[ -d "$app" ]] && ! release_signed "$app" && [[ -d "$user_data" ]]; then
  moved="$backup/Avazal user data $(date +%Y%m%d-%H%M%S)"
  mkdir -p "$backup"
  mv "$user_data" "$moved"
  echo "Moved the local build's user data to $moved. Sign in again once."
fi

ditto "$download" "$work/Avazal.app"
bash "$(dirname "$0")/install-app.sh" "$work/Avazal.app" "$applications" "$backup"
if [[ -n $running ]]; then open -g "$app"; fi
echo "Avazal $version from $feed is installed. It now updates itself like every user's app."
