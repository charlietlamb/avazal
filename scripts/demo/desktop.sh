#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DESKTOP="$ROOT/apps/desktop"
STATE="$ROOT/.e2e/demo-desktop"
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
  source "$DESKTOP/scripts/inputs.sh"
  key="$(inputs_key apps/desktop/src apps/desktop/icons apps/desktop/electron.vite.config.ts apps/web packages package.json bun.lock </dev/null)"
  if [ "$(cat "$STAMP" 2>/dev/null)" = "$key" ]; then return 0; fi
  if [[ "$node_options" != *max-old-space-size* ]]; then
    node_options="${node_options:+$node_options }--max-old-space-size=8192"
  fi
  echo "building $NAME (the first build takes a few minutes)"
  (cd "$DESKTOP" && NODE_OPTIONS="$node_options" bun run build >"$STATE/build.log" 2>&1) \
    || { tail -40 "$STATE/build.log" >&2; exit 1; }
  echo "$key" >"$STAMP"
}

run() {
  local executable="${DEMO_ELECTRON:-}" args=(--use-mock-keychain)
  if [ -z "$executable" ]; then executable="$(bash "$DESKTOP/scripts/dev-app.sh" demo)"; fi
  if [ "$(uname -s)" = Linux ]; then
    args+=(--password-store=basic)
    if [ "$(id -u)" = 0 ]; then args+=(--no-sandbox); fi
  fi
  echo $$ >"$STATE/app.pid"
  AVAZAL_APP_NAME="$NAME" \
    AVAZAL_USER_DATA="$STATE/user-data" \
    AVAZAL_DEMO_ROOT="$ROOT" \
    AVAZAL_DESKTOP_SCHEME=com.avazal.desktop.demo \
    AVAZAL_API_URL="http://127.0.0.1:${DEMO_SERVER_PORT:-3041}" \
    AVAZAL_WEB_URL="http://127.0.0.1:${DEMO_WEB_PORT:-3040}" \
    exec "$executable" "${args[@]}" "$@" "$DESKTOP" </dev/null >"$STATE/app.log" 2>&1
}

preflight() {
  source "$ROOT/scripts/e2e/services.sh"
  if ! command -v bun >/dev/null 2>&1; then
    echo no-bun
  elif [ "${E2E_SERVICES:-}" = private ] || (exec 3<>/dev/tcp/127.0.0.1/5433) 2>/dev/null; then
    echo ready
  elif docker info >/dev/null 2>&1; then
    echo db-up
  elif [ -n "$(postgres_bin)" ]; then
    echo ready
  elif command -v docker >/dev/null 2>&1; then
    echo docker-stopped
  else
    echo no-postgres
  fi
}

trap '' HUP
mkdir -p "$STATE"
cd "$ROOT"
command="${1:-open}"
case "$command" in
  build | preflight | run | quit | open) shift || true ;;
  *) command=open ;;
esac
case "$command" in
  build) build ;;
  preflight) preflight ;;
  run) run "$@" ;;
  quit) quit_app; echo "$NAME quit" ;;
  open)
    quit_app
    build
    nohup bash "$0" run "$@" >/dev/null 2>&1 &
    echo "$NAME is starting; it starts the demo stack if it isn't running. Logs in $STATE/app.log"
    ;;
esac
