#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
AXIOM_URL="${AXIOM_URL:-https://api.axiom.co}"
: "${AXIOM_TOKEN:?set AXIOM_TOKEN}"

axiom() {
  local method="$1" path="$2"
  shift 2
  curl --fail-with-body --silent --show-error -X "$method" "$AXIOM_URL/v2/$path" \
    -H "Authorization: Bearer $AXIOM_TOKEN" -H 'Content-Type: application/json' "$@"
}

upsert() {
  local kind="$1" body="$2" name id
  name="$(jq -r .name <<<"$body")"
  id="$(axiom GET "$kind" | jq -r --arg name "$name" 'map(select(.name == $name)) | .[0].id // empty')"
  if [ -n "$id" ]; then
    axiom PUT "$kind/$id" -d "$body" >/dev/null
    echo "updated $kind $name" >&2
  else
    axiom POST "$kind" -d "$body" >/dev/null
    echo "created $kind $name" >&2
  fi
}

ensure_slack() {
  local name="$1" url="$2"
  [ -n "$url" ] || return 0
  upsert notifiers "$(jq -cn --arg name "$name" --arg url "$url" '{name: $name, properties: {slack: {slackUrl: $url}}}')"
}

main() {
  local notifiers
  ensure_slack "avazal · hoplite" "${HOPLITE_ALERT_WEBHOOK_URL:-}"
  ensure_slack "avazal · slack" "${SLACK_ALERT_WEBHOOK_URL:-}"
  notifiers="$(axiom GET notifiers | jq -c '[.[] | select(.name | startswith("avazal · ")) | .id]')"
  jq -c --argjson notifiers "$notifiers" '.[] | . + {notifierIds: $notifiers, resolvable: true}' \
    "$ROOT/infra/axiom/monitors.json" | while read -r monitor; do
    upsert monitors "$monitor"
  done
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
