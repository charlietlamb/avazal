#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DESKTOP="$ROOT/apps/desktop"
source "$DESKTOP/scripts/inputs.sh"
STATE="${DEMO_STATE_DIR:-$ROOT/.e2e/demo}/desktop"
API_URL="http://127.0.0.1:${DEMO_SERVER_PORT:-3041}"
WEB_URL="http://127.0.0.1:${DEMO_WEB_PORT:-3040}"
STAMP="$DESKTOP/out/.demo-build"
NAME="Avazal Demo"

running() {
  [ -f "$STATE/app.pid" ] && kill -0 "$(cat "$STATE/app.pid")" 2>/dev/null
}

quit_app() {
  if running; then
    local pid
    pid="$(cat "$STATE/app.pid")"
    kill -TERM "$pid"
    for _ in $(seq 1 50); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.1
    done
    kill -KILL "$pid" 2>/dev/null || true
  fi
  rm -f "$STATE/app.pid"
}

build() {
  local key node_options="${NODE_OPTIONS:-}"
  key="$(inputs_key apps/desktop/src apps/desktop/electron.vite.config.ts apps/web packages package.json bun.lock </dev/null)"
  if [ "$(cat "$STAMP" 2>/dev/null)" = "$key" ]; then return 0; fi
  if [[ "$node_options" != *max-old-space-size* ]]; then
    node_options="${node_options:+$node_options }--max-old-space-size=8192"
  fi
  echo "building $NAME (the first build takes a few minutes)"
  (cd "$DESKTOP" && NODE_OPTIONS="$node_options" bun run build >"$STATE/build.log" 2>&1) \
    || { tail -40 "$STATE/build.log" >&2; exit 1; }
  echo "$key" >"$STAMP"
}

launch() {
  local executable args=(--use-mock-keychain)
  if [ "$(uname -s)" = Linux ]; then
    args+=(--password-store=basic)
    if [ "$(id -u)" = 0 ]; then args+=(--no-sandbox); fi
  fi
  executable="$(bash "$DESKTOP/scripts/dev-app.sh" demo)"
  AVAZAL_APP_NAME="$NAME" \
    AVAZAL_USER_DATA="$STATE/user-data" \
    AVAZAL_DESKTOP_SCHEME=com.avazal.desktop.demo \
    AVAZAL_API_URL="$API_URL" \
    AVAZAL_WEB_URL="$WEB_URL" \
    AVAZAL_TEST_ORG_SIGN_IN=1 \
    nohup "$executable" "${args[@]}" "$@" "$DESKTOP" </dev/null >"$STATE/app.log" 2>&1 &
  echo $! >"$STATE/app.pid"
}

trap '' HUP
if [ "${1:-}" = quit ]; then
  quit_app
  echo "$NAME quit"
  exit 0
fi
if ! curl -sf -m 5 "$API_URL/healthz" >/dev/null; then
  echo "The demo stack is not running on $API_URL. Start it with: bun run demo:up" >&2
  exit 1
fi
mkdir -p "$STATE"
cd "$ROOT"
quit_app
rm -rf "$STATE/user-data"
build
launch "$@"
echo "$NAME is starting, signed in as charlie@avazal.test against $API_URL"
echo "  after bun run demo:reset, run bun run demo:desktop again for a clean app"
echo "  quit it with bun run demo:desktop quit; logs in $STATE/app.log"
