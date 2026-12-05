#!/usr/bin/env bash
set -euo pipefail

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$INFRA/deploy-server.sh"
source "$INFRA/server.sh"

SOURCE_TAG=avazal:source
VALUES="$(mktemp -d)"
trap 'rm -rf "$VALUES"' EXIT

parameter_name() {
  echo "/${SECRETS_PREFIX}/$1"
}

service_secrets() {
  aws_ apprunner describe-service --service-arn "$1" \
    --query Service.SourceConfiguration.ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets --output json \
    | jq -cS '. // {}'
}

secret_source() {
  aws_ ssm list-tags-for-resource --resource-type Parameter --resource-id "$(parameter_name "$1")" \
    --query "TagList[?Key=='$SOURCE_TAG'].Value | [0]" --output text 2>/dev/null || echo None
}

copy_secret() {
  local name="$1" secret="$2" parameter="/${SECRETS_PREFIX}/$1" value="$VALUES/$1"
  if ! aws_ secretsmanager get-secret-value --secret-id "$secret" --query SecretString --output json 2>/dev/null \
    | jq -j . >"$value"; then
    [ "$DRY_RUN" = 1 ] || fail "could not read $secret"
    note "cannot read $secret; planning the copy anyway"
  elif [ ! -s "$value" ]; then
    fail "$secret is empty"
  elif [ "$(wc -c <"$value")" -gt 4096 ]; then
    fail "$secret is over the 4 KB limit of a Standard parameter"
  fi
  if aws_ ssm get-parameter --name "$parameter" --with-decryption --query Parameter.Value --output json 2>/dev/null \
    | jq -j . >"$value.current" && [ -s "$value" ] && cmp -s "$value" "$value.current"; then
    note "parameter $parameter matches $secret"
  else
    change ssm put-parameter --name "$parameter" --type SecureString --tier Standard --overwrite \
      --value "file://$value" >/dev/null
  fi
  if [ "$(secret_source "$name")" != "$secret" ]; then
    change ssm add-tags-to-resource --resource-type Parameter --resource-id "$parameter" \
      --tags "Key=$SOURCE_TAG,Value=$secret" >/dev/null
  fi
}

point_service() {
  local arn="$1" desired="$2" current source operation
  current="$(service_secrets "$arn")"
  if [ "$current" = "$desired" ]; then
    note "$APP secret references unchanged"
    return
  fi
  jq -rn --argjson from "$current" --argjson to "$desired" \
    '$to | to_entries[] | select($from[.key] != .value) | "secret \(.key): \($from[.key]) -> \(.value)"' >&2
  if [ "$DRY_RUN" = 1 ]; then
    note "dry run: $APP not updated"
    return
  fi
  sleep 15
  source="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.SourceConfiguration --output json \
    | jq --argjson secrets "$desired" '.ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets = $secrets
      | del(.CodeRepository)')"
  operation="$(aws_ apprunner update-service --service-arn "$arn" --source-configuration "$source" \
    --query OperationId --output text)"
  log "update operation $operation"
  if ! wait_for_operation "$arn" "$operation" || ! healthy_at "$arn" "$(current_image "$arn" | sed 's/.*://')"; then
    fail "$APP did not come back healthy; App Runner keeps the previous configuration on a failed deployment"
  fi
}

migrate() {
  local arn="$1" account="$2" secrets name secret role
  role="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.InstanceConfiguration.InstanceRoleArn --output text)"
  [ -n "$role" ] && [ "$role" != None ] || fail "$APP has no instance role"
  ensure_inline_policy "${role##*/}" read-parameters "$(parameters_policy "$account")"
  secrets="$(service_secrets "$arn")"
  for name in $(jq -r 'to_entries[] | select(.value | startswith("arn:aws:secretsmanager:")) | .key' <<<"$secrets"); do
    secret="$(jq -r --arg name "$name" '.[$name]' <<<"$secrets")"
    [[ "$secret" =~ ^arn:aws:secretsmanager:[^:]+:[0-9]+:secret:[^:]+$ ]] \
      || fail "$name references a JSON key or version ($secret); move it by hand"
    copy_secret "$name" "$secret"
  done
  point_service "$arn" "$(jq -cS --arg prefix "arn:aws:ssm:${REGION}:${account}:parameter/${SECRETS_PREFIX}/" \
    'with_entries(if .value | startswith("arn:aws:secretsmanager:") then .value = $prefix + .key else . end)' <<<"$secrets")"
}

deleted_on() {
  aws_ secretsmanager describe-secret --secret-id "$1" --query DeletedDate --output text
}

rollback() {
  local arn="$1" secrets name secret
  secrets="$(service_secrets "$arn")"
  for name in $(jq -r 'to_entries[] | select(.value | startswith("arn:aws:ssm:")) | .key' <<<"$secrets"); do
    secret="$(secret_source "$name")"
    [ "$secret" != None ] || fail "parameter $(parameter_name "$name") has no $SOURCE_TAG tag; set its Secrets Manager ARN by hand"
    if [ "$(deleted_on "$secret")" != None ]; then
      change secretsmanager restore-secret --secret-id "$secret" >/dev/null
    fi
    secrets="$(jq -cS --arg name "$name" --arg secret "$secret" '.[$name] = $secret' <<<"$secrets")"
  done
  point_service "$arn" "$secrets"
}

retire() {
  local arn="$1" secrets name secret
  secrets="$(service_secrets "$arn")"
  jq -e 'all(.[]; startswith("arn:aws:ssm:"))' <<<"$secrets" >/dev/null \
    || fail "$APP still references Secrets Manager; run migrate first"
  for name in $(jq -r 'keys[]' <<<"$secrets"); do
    secret="$(secret_source "$name")"
    if [ "$secret" = None ]; then
      note "parameter $(parameter_name "$name") has no Secrets Manager source"
    elif [ "$(deleted_on "$secret" 2>/dev/null || echo gone)" != None ]; then
      note "$secret already deleted or scheduled for deletion"
    else
      change secretsmanager delete-secret --secret-id "$secret" --recovery-window-in-days 30 >/dev/null
    fi
  done
}

secrets_main() {
  local arn account
  arn="$(service_arn)"
  [ -n "$arn" ] && [ "$arn" != None ] || fail "App Runner service $APP not found"
  account="$(account_id)"
  case "${1:-migrate}" in
    migrate) migrate "$arn" "$account" ;;
    rollback) rollback "$arn" ;;
    retire) retire "$arn" ;;
    *) fail "usage: bash infra/secrets-to-ssm.sh [migrate|rollback|retire]" ;;
  esac
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  secrets_main "$@"
fi
