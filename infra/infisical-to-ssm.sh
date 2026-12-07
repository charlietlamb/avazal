#!/usr/bin/env bash
set -euo pipefail

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$INFRA/deploy-server.sh"
source "$INFRA/server.sh"

INFISICAL_ENV="${INFISICAL_ENV:-prod}"
INFISICAL_FOLDERS="${INFISICAL_FOLDERS:-agents ai anthropic app auth autumn context email google ledger observability slack}"
PRUNE_UNMANAGED="${PRUNE_UNMANAGED:-0}"
DEPLOY_OWNED=" DATA_KMS_KEY_ID LEDGER_DATA_KMS_ROLE_ARN WORKER_ENABLED "
SYNCED=()

infisical_credentials() {
  [ -z "${INFISICAL_CLIENT_ID:-}${INFISICAL_CLIENT_SECRET:-}${INFISICAL_TOKEN:-}" ] || return 0
  [ -z "${GITHUB_ACTIONS:-}" ] \
    || fail "INFISICAL_CLIENT_ID and INFISICAL_CLIENT_SECRET are not set; add the Infisical machine identity as repository secrets"
  command -v infisical >/dev/null || fail "set INFISICAL_CLIENT_ID and INFISICAL_CLIENT_SECRET, or install the infisical CLI and log in"
  INFISICAL_TOKEN="$(infisical user get token --plain </dev/null)" || fail "infisical is not logged in; run infisical login"
  export INFISICAL_TOKEN
}

parameter_for() {
  case "$1" in
    LEDGER_*) echo "/${LEDGER_SECRETS_PREFIX}/$1" ;;
    *) echo "/${SECRETS_PREFIX}/$1" ;;
  esac
}

stored_parameters() {
  local prefix
  for prefix in "$SECRETS_PREFIX" "$LEDGER_SECRETS_PREFIX"; do
    aws_ ssm get-parameters-by-path --path "/${prefix}/" --query 'Parameters[].Name' --output text \
      | tr '\t' '\n' | sed '/^$/d;/^None$/d' || return 1
  done
}

sync_secret() {
  local key="$1" folder="$2" value="$VALUES/$1"
  if [[ $key == AWS_* || $DEPLOY_OWNED == *" $key "* ]]; then
    log "skipping $key from /$folder: the deploy or the instance role provides it"
  elif [ ! -s "$value" ]; then
    log "skipping $key from /$folder: empty"
  elif [ "$(wc -c <"$value")" -gt 4096 ]; then
    fail "$key in /$folder is over the 4 KB limit of a Standard parameter"
  else
    ensure_secret_parameter "$(parameter_for "$key")" "$value" "infisical:${INFISICAL_ENV}/$folder"
    SYNCED+=("$(parameter_for "$key")")
  fi
}

prune_parameter() {
  local name="$1" source
  source="$(parameter_source "$name")"
  if [[ $source == infisical:* || $PRUNE_UNMANAGED == 1 ]]; then
    change ssm delete-parameter --name "$name" >/dev/null
  else
    log "$name is not in Infisical $INFISICAL_ENV; kept (source $source)"
  fi
}

sync_main() {
  local listing stored key folder name
  infisical_credentials
  VALUES="$(mktemp -d)"
  trap 'rm -rf "$VALUES"' EXIT
  listing="$(bun "$ROOT/scripts/cloud/infisical-export.ts" "$VALUES" $INFISICAL_FOLDERS)" \
    || fail "could not read Infisical $INFISICAL_ENV"
  [ -n "$listing" ] || fail "Infisical $INFISICAL_ENV returned no secrets; refusing to prune every parameter"
  stored="$(stored_parameters)" || fail "could not list the secret parameters"
  while IFS=$'\t' read -r key folder; do
    sync_secret "$key" "$folder"
  done <<<"$listing"
  for name in $stored; do
    [[ " ${SYNCED[*]} " == *" $name "* ]] || prune_parameter "$name"
  done
  log "synced ${#SYNCED[@]} secrets from Infisical $INFISICAL_ENV"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  sync_main "$@"
fi
