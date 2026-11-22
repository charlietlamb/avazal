#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DESKTOP="$ROOT/apps/desktop"
NAME="Avazal Demo"
APPLICATIONS="${DEMO_APPLICATIONS:-$HOME/Applications}"
TARGET="$APPLICATIONS/$NAME.app"
STAGING="$APPLICATIONS/.$NAME.app.new"
LAUNCHER=avazal-demo-launch

bash "$ROOT/scripts/demo/desktop.sh" build
if [ "$(uname -s)" != Darwin ]; then
  echo "$NAME is built. This system has no app bundle; open it with: bun run demo:desktop"
  exit 0
fi

executable="$(bash "$DESKTOP/scripts/dev-app.sh" demo)"
bash "$ROOT/scripts/demo/desktop.sh" quit >/dev/null
rm -rf "$STAGING"
mkdir -p "$APPLICATIONS"
ditto "${executable%/Contents/MacOS/*}" "$STAGING"

{
  echo '#!/bin/bash'
  printf 'root=%q\n' "$ROOT"
  cat <<'LAUNCH'
login_path="$("${SHELL:-/bin/zsh}" -ilc 'printf "\n%s" "$PATH"' </dev/null 2>/dev/null | tail -1)"
export PATH="${login_path:+$login_path:}$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
export DEMO_ELECTRON="$(cd "$(dirname "$0")" && pwd)/Avazal Demo"
if [ ! -f "$root/apps/desktop/out/main/index.js" ]; then
  osascript -e 'display alert "Avazal Demo needs a build" message "In the repository, run: bun run demo:install"'
  exit 1
fi
exec bash "$root/scripts/demo/desktop.sh" run
LAUNCH
} >"$STAGING/Contents/MacOS/$LAUNCHER"
chmod +x "$STAGING/Contents/MacOS/$LAUNCHER"
/usr/libexec/PlistBuddy -c "Set :CFBundleExecutable $LAUNCHER" "$STAGING/Contents/Info.plist"
codesign --force --deep --sign - "$STAGING" 2>/dev/null

pkill -TERM -f "^$TARGET/Contents/MacOS/" || true
while pgrep -qf "^$TARGET/Contents/MacOS/"; do sleep 0.2; done
rm -rf "$TARGET"
mv "$STAGING" "$TARGET"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$TARGET" >/dev/null 2>&1 || true
echo "Installed $TARGET. Open Avazal Demo from Spotlight or Finder, then keep it in the Dock."
