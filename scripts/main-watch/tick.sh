#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/paths.sh"
source "$(dirname "${BASH_SOURCE[0]}")/../workspace-paths/changed.sh"

app=/Applications/Avazal.app
binary="$app/Contents/MacOS/Avazal"
bundle_id=com.avazal.desktop
api_url="${AVAZAL_PROD_API_URL:-https://api.avazal.com}"
quiet_seconds="${MAIN_WATCH_QUIET_SECONDS:-900}"
max_wait_seconds="${MAIN_WATCH_MAX_WAIT_SECONDS:-3600}"
lag_alert_seconds="${MAIN_WATCH_LAG_ALERT_SECONDS:-7200}"
alert_region="${MAIN_WATCH_ALERT_REGION:-us-east-2}"
alert_topic="${MAIN_WATCH_ALERT_TOPIC:-avazal-server-alarms}"
failed_step=""

log() {
  echo "$(date '+%F %T') $*"
}

notify() {
  osascript -e "display notification \"$1\" with title \"Avazal main\"" >/dev/null 2>&1 || true
}

alert() {
  local topic
  notify "$1"
  topic="$(aws --region "$alert_region" sns list-topics \
    --query "Topics[?ends_with(TopicArn, ':$alert_topic')].TopicArn | [0]" --output text 2>/dev/null)" || topic=""
  if [[ $topic == arn:* ]] && aws --region "$alert_region" sns publish --topic-arn "$topic" \
    --subject "Avazal main watch" --message "$1" >/dev/null 2>&1; then
    log "alert sent to $alert_topic"
  else
    log "could not publish to the $alert_topic SNS topic (run infra/alarms.sh); notified locally only"
  fi
}

step() {
  failed_step="$1"
  "${@:2}"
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
  local message="$1 failed at ${target:0:8} during $failed_step"
  echo "$target" >"$state/failed-$1"
  echo "$(date '+%F %T') $message" >"$state/last-failure"
  log "$message"
  if [[ $1 == deploy ]]; then
    alert "$message. Run: bun main:watch status"
  else
    notify "$message. Run: bun main:watch status"
  fi
}

build_app() {
  if [[ $(cat "$state/built" 2>/dev/null) == "$target" ]] || failed_on build; then
    return
  fi
  if [[ -d "$cache/local-update.lock" ]]; then
    log "another local build is running; retrying next tick"
    return
  fi
  log "building Avazal at ${target:0:8}"
  if step install install_dependencies && step update-local bash apps/desktop/scripts/update-local.sh avazal; then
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

install_dependencies() {
  bun install --frozen-lockfile >/dev/null
}

verify() {
  bunx turbo run typecheck test --filter=@avazal/server... --concurrency=4 --output-logs=errors-only 2>&1 | tail -40
}

now() {
  date +%s
}

note_once() {
  if [[ $(cat "$state/deploy-note" 2>/dev/null) != "$1" ]]; then
    echo "$1" >"$state/deploy-note"
    log "$1"
  fi
}

known_revision() {
  [[ -n $1 ]] && { git cat-file -e "$1^{commit}" 2>/dev/null || git fetch --quiet origin "$1" 2>/dev/null; }
}

changed_since() {
  local changed
  known_revision "$2" || return 0
  changed="$(changed_paths "$1" "$2" "$target")" || return 0
  [[ -n $changed ]]
}

seen_since() {
  local seen
  seen="$(cat "$state/main-seen" 2>/dev/null)"
  if [[ ${seen%% *} != "$target" ]]; then
    seen="$target $(now)"
    echo "$seen" >"$state/main-seen"
  fi
  echo "${seen##* }"
}

deploy_due() {
  local paths="$1" deployed="$2" pending="$state/$1-pending" seen
  seen="$(seen_since)"
  if [[ ${MAIN_WATCH_FORCE:-0} == 1 ]]; then
    log "forced $paths deploy of ${target:0:8}"
    return 0
  fi
  if ! changed_since "$paths" "$deployed"; then
    rm -f "$pending"
    note_once "no $paths changes between ${deployed:0:8} and ${target:0:8}; not deploying"
    return 1
  fi
  [[ -f "$pending" ]] || now >"$pending"
  if (($(now) - seen < quiet_seconds && $(now) - $(cat "$pending") < max_wait_seconds)); then
    note_once "$paths changed at ${target:0:8}; deploying once main is quiet for $((quiet_seconds / 60)) min"
    return 1
  fi
}

deploy() {
  log "deploying ${target:0:8} to production"
  use_file_docker_credentials
  if step docker ensure_docker && step install install_dependencies && step verify verify &&
    step backup bash infra/backup-data-loss.sh && step deploy-server bash infra/deploy-server.sh; then
    rm -f "$state/server-pending"
    log "production is on ${target:0:8}"
  else
    mark_failed deploy
  fi
}

alert_if_lagging() {
  local production="$1" since waited
  since="$(cat "$state/server-pending" 2>/dev/null)" || return 0
  waited=$(($(now) - since))
  if ((waited > lag_alert_seconds)) && [[ $(cat "$state/lag-alerted" 2>/dev/null) != "$since" ]]; then
    echo "$since" >"$state/lag-alerted"
    alert "Production (${production:0:8}) has missed server changes on main (${target:0:8}) for $((waited / 60)) min. Run: bun main:watch status"
  fi
}

deploy_server() {
  local production
  production="$(production_revision)"
  if [[ $production == "$target" ]]; then
    rm -f "$state/server-pending"
    return
  fi
  if ! failed_on deploy && deploy_due server "$production"; then
    deploy
  fi
  alert_if_lagging "$production"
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
    log "Avazal is in front; restarting it later"
    if [[ $(cat "$state/announced" 2>/dev/null) != "$(cat "$state/built")" ]]; then
      cp "$state/built" "$state/announced"
      notify "Update ready ($(cut -c1-8 "$state/built")). Quit and reopen Avazal to load it."
    fi
    return
  fi
  pkill -TERM -f "^$binary"
  while pgrep -qf "^$binary"; do sleep 0.5; done
  open -g "$app" || { sleep 2; open -g "$app"; }
  rm -f "$state/restart"
  log "restarted Avazal on $(cat "$state/built" | cut -c1-8)"
}

main() {
  take_tick_lock
  date '+%F %T' >"$state/last-tick"
  trim_log
  sync_checkout
  cd "$checkout"
  build_app
  deploy_server
  restart_app
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  main
fi
