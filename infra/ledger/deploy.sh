#!/usr/bin/env bash
set -euo pipefail

LEDGER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="${APP:-avazal-ledger}"
DOCKERFILE="${DOCKERFILE:-apps/ledger-api/Dockerfile}"
SECRETS_PREFIX="${SECRETS_PREFIX:-avazal/ledger}"
MIGRATOR_PARAMETER="${MIGRATOR_PARAMETER:-/avazal/ledger-migrator/DATABASE_URL}"
source "$LEDGER/../deploy-server.sh"

service_origin() {
  if [ -n "${API_ORIGIN:-}" ]; then
    echo "$API_ORIGIN"
    return
  fi
  echo "https://$(aws_ apprunner describe-service --service-arn "$1" --query Service.ServiceUrl --output text)"
}

migrate_ledger() {
  local url
  url="$(aws_ ssm get-parameter --name "$MIGRATOR_PARAMETER" --with-decryption \
    --query Parameter.Value --output text)" || return 1
  [ -z "${GITHUB_ACTIONS:-}" ] || echo "::add-mask::$url"
  (cd "$ROOT" && bun install --frozen-lockfile --ignore-scripts >/dev/null)
  DATABASE_URL="$url" bun run --cwd "$ROOT/packages/ledger" db:migrate
}

update_ledger() {
  local arn="$1" image="$2" origin="$3" start source
  start="$(start_command "${image##*:}")" || start=""
  [ -n "$start" ] || log "no CMD in $DOCKERFILE at ${image##*:}; keeping the service's start command"
  source="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.SourceConfiguration --output json \
    | jq --arg image "$image" --arg origin "$origin" --argjson secrets "$(server_secrets)" --arg start "$start" '
      .ImageRepository.ImageIdentifier = $image
      | .ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets =
          ($secrets + (.ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets // {}))
      | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.API_ORIGIN = $origin
      | if $start == "" then . else .ImageRepository.ImageConfiguration.StartCommand = $start end
      | del(.CodeRepository)')"
  aws_ apprunner update-service --service-arn "$arn" --source-configuration "$source" \
    --health-check-configuration "$HEALTH_CHECK" --query OperationId --output text
}

main() {
  local account registry tag image arn previous origin operation
  trap 'exit 130' INT TERM
  account="$(aws_ sts get-caller-identity --query Account --output text)"
  registry="${account}.dkr.ecr.${REGION}.amazonaws.com"
  tag="$(revision)"
  image="${registry}/${APP}:${tag}"
  arn="$(service_arn)"
  [ -n "$arn" ] && [ "$arn" != None ] || fail "App Runner service $APP not found; run infra/ledger/bootstrap.sh first"
  previous="$(current_image "$arn")"
  origin="$(service_origin "$arn")"
  API_URL="$origin"
  log "deploying $image to $origin (previous $previous)"
  ensure_log_retention
  ensure_image_lifecycle

  if [ "$SKIP_BUILD" = 1 ]; then
    image_exists "$tag" || fail "image tag $tag is not in ECR"
  else
    build_and_push "$registry" "$image" "$tag"
  fi

  if [ "$SKIP_MIGRATE" = 1 ]; then
    log "migrations skipped"
  else
    migrate_ledger || fail "ledger migrations failed; $tag is not deployed"
  fi

  operation="$(update_ledger "$arn" "$image" "$origin")"
  [ -n "$operation" ] && [ "$operation" != None ] || fail "App Runner started no update for $tag"
  log "update operation $operation"
  if wait_for_operation "$arn" "$operation" && healthy_at "$tag"; then
    log "deployed $tag"
    prune_images "$tag ${previous##*:}"
    return 0
  fi

  if [ "$ROLLBACK_ON_FAILURE" = 1 ] && [ "$previous" != "$image" ]; then
    log "rolling back to $previous"
    operation="$(update_ledger "$arn" "$previous" "$origin")"
    wait_for_operation "$arn" "$operation" || log "rollback operation did not succeed; check the App Runner console"
  fi
  fail "deploy of $tag failed"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
