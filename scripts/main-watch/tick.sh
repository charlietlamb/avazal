#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/paths.sh"

app="/Applications/Avazal Dev.app"
binary="$app/Contents/MacOS/Avazal Dev"
bundle_id=com.avazal.desktop.dev
api_url="${AVAZAL_PROD_API_URL:-https://api.avazal.com}"
web_url="${AVAZAL_PROD_WEB_URL:-https://www.avazal.com}"
picked_branch_file="$cache/branch-app/branch"

log() {
  echo "$(date '+%F %T') $*"
}

notify() {
  osascript -e "display notification \"$1\" with title \"Avazal main\"" >/dev/null 2>&1 || true
}

take_tick_lock() {
  if [[ ${MAIN_WATCH_LOCKED:-} != 1 ]] && ! mkdir "$tick_lock" 2>/dev/null; then
    if kill -0 "$(cat "$tick_lock/pid" 2>/dev/null)" 2>/dev/null; then
      log "another tick is running"
      exit 0
    fi
    log "clearing a stale tick lock"
  fi
  echo $$ >"$tick_lock/pid"
  export MAIN_WATCH_LOCKED=1
  trap 'rm -rf "$tick_lock"' EXIT
}

trim_log() {
  if [[ -f "$log_file" && $(stat -f %z "$log_file") -gt 5000000 ]]; then
    tail -c 1000000 "$log_file" >"$log_file.tmp"
    cat "$log_file.tmp" >"$log_file"
    rm -f "$log_file.tmp"
  fi
}

sync_checkout() {
  git -C "$checkout" fetch --quiet origin main
  target=$(git -C "$checkout" rev-parse origin/main)
  if [[ $(git -C "$checkout" rev-parse HEAD) != "$target" ]]; then
    log "main moved to $(git -C "$checkout" log -1 --format='%h %s' "$target")"
    git -C "$checkout" checkout --quiet --force --detach "$target"
    git -C "$checkout" clean -fdq
    exec bash "$checkout/scripts/main-watch/tick.sh"
  fi
}

failed_on() {
  [[ $(cat "$state/failed-$1" 2>/dev/null) == "$target" ]]
}

mark_failed() {
  echo "$target" >"$state/failed-$1"
  notify "$1 failed at ${target:0:8}. Run: bun main:watch status"
  log "$1 failed at $target"
}

build_app() {
  if [[ $(cat "$state/built" 2>/dev/null) == "$target" ]] || failed_on build; then
    return
  fi
  local picked
  picked=$(cat "$picked_branch_file" 2>/dev/null || echo main)
  if [[ $picked != main ]]; then
    log "Avazal Dev runs $picked; skipping main at ${target:0:8} (bun desktop:branch main to follow main again)"
    echo "$target" >"$state/built"
    return
  fi
  if [[ -d "$cache/local-update.lock" ]]; then
    log "another local build is running; retrying next tick"
    return
  fi
  log "building Avazal Dev at ${target:0:8}"
  if bun install --frozen-lockfile >/dev/null &&
    AVAZAL_API_URL="$api_url" AVAZAL_WEB_URL="$web_url" bash apps/desktop/scripts/update-local.sh; then
    echo "$target" >"$state/built"
    touch "$state/restart"
  else
    mark_failed build
  fi
}

deployed_image_tag() {
  (source infra/deploy-server.sh && current_image "$(service_arn)") 2>/dev/null | sed 's/.*://' || true
}

production_revision() {
  curl -fsS --max-time 15 "$api_url/healthz/deep" 2>/dev/null | jq -er .revision 2>/dev/null ||
    deployed_image_tag
}

ensure_docker() {
  if docker info >/dev/null 2>&1; then
    return
  fi
  log "starting OrbStack"
  orb start >/dev/null 2>&1 || true
  for _ in $(seq 1 30); do
    docker info >/dev/null 2>&1 && return
    sleep 2
  done
  return 1
}

use_file_docker_credentials() {
  local home="${DOCKER_CONFIG:-$HOME/.docker}" own="$state/docker"
  mkdir -p "$own"
  chmod 700 "$own"
  for shared in cli-plugins contexts buildx; do
    [[ -e "$home/$shared" && ! -e "$own/$shared" ]] && ln -s "$home/$shared" "$own/$shared"
  done
  jq -n --arg context "$(jq -r '.currentContext // "default"' "$home/config.json" 2>/dev/null || echo default)" \
    '{currentContext: $context, auths: {}}' >"$own/config.json"
  export DOCKER_CONFIG="$own"
}

verify() {
  bun run typecheck 2>&1 | tail -30 &&
    (cd apps/server && bun run test) &&
    (cd packages/agents && bun run test)
}

deploy_server() {
  if [[ $(production_revision) == "$target" ]] || failed_on deploy; then
    return
  fi
  log "deploying ${target:0:8} to production"
  use_file_docker_credentials
  if ensure_docker && bun install --frozen-lockfile >/dev/null && verify &&
    bash infra/backup-data-loss.sh && bash infra/deploy-server.sh; then
    log "production is on ${target:0:8}"
  else
    mark_failed deploy
  fi
}

restart_app() {
  if [[ ! -f "$state/restart" ]]; then
    return
  fi
  if ! pgrep -qf "^$binary"; then
    rm -f "$state/restart"
    return
  fi
  if lsappinfo info -only bundleid "$(lsappinfo front)" | grep -q "\"$bundle_id\""; then
    log "Avazal Dev is in front; restarting it later"
    if [[ $(cat "$state/announced" 2>/dev/null) != "$(cat "$state/built")" ]]; then
      cp "$state/built" "$state/announced"
      notify "Update ready ($(cut -c1-8 "$state/built")). Quit and reopen Avazal Dev to load it."
    fi
    return
  fi
  pkill -TERM -f "^$binary"
  while pgrep -qf "^$binary"; do sleep 0.5; done
  open -g "$app" || { sleep 2; open -g "$app"; }
  rm -f "$state/restart"
  log "restarted Avazal Dev on $(cat "$state/built" | cut -c1-8)"
}

main() {
  take_tick_lock
  trim_log
  sync_checkout
  cd "$checkout"
  build_app
  deploy_server
  restart_app
}

main
