#!/usr/bin/env bash
set -euo pipefail

LEDGER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="${APP:-avazal-ledger}"
DOCKERFILE="${DOCKERFILE:-apps/ledger-api/Dockerfile}"
SECRETS_PREFIX="${SECRETS_PREFIX:-avazal/ledger}"
MIGRATOR_PARAMETER="${MIGRATOR_PARAMETER:-/avazal/ledger-migrator/DATABASE_URL}"
source "$LEDGER/../deploy-server.sh"
MIGRATIONS_DIR="${LEDGER_MIGRATIONS:-$ROOT/packages/ledger/drizzle-ledger}"
JOURNAL="$MIGRATIONS_DIR/meta/_journal.json"
BREAKING_ACCEPTED="$MIGRATIONS_DIR/breaking.json"
LEDGER_MIGRATOR="${MIGRATOR/process.env.MIGRATIONS_FOLDER/process.env.MIGRATIONS_FOLDER, migrationsSchema: \"drizzle\", migrationsTable: \"__ledger_migrations\"}"

service_config() {
  aws_ apprunner describe-service --service-arn "$1" --query Service --output json \
    | jq -c '{url: .ServiceUrl, source: (.SourceConfiguration | del(.CodeRepository)), health: .HealthCheckConfiguration}'
}

restore_service() {
  aws_ apprunner update-service --service-arn "$1" \
    --source-configuration "$(jq -c .source <<<"$2")" \
    --health-check-configuration "$(jq -c .health <<<"$2")" --query OperationId --output text
}

applied_ledger_migrations() {
  if [ "$(psql "$1" -XAtc "select to_regclass('drizzle.__ledger_migrations') is null")" = t ]; then
    echo 0
    return
  fi
  psql "$1" -XAtc 'select count(*) from drizzle.__ledger_migrations'
}

migrate_ledger() {
  local url applied refused
  url="$(aws_ ssm get-parameter --name "$MIGRATOR_PARAMETER" --with-decryption \
    --query Parameter.Value --output text)" || return 1
  [ -z "${GITHUB_ACTIONS:-}" ] || echo "::add-mask::$url"
  applied="$(applied_ledger_migrations "$url")" || return 1
  [[ "$applied" =~ ^[0-9]+$ ]] || { log "unexpected ledger migration count: $applied"; return 1; }
  refused=""
  if [ "$applied" = 0 ]; then
    log "fresh ledger schema; applying every migration"
  else
    refused="$(non_additive_migrations "$applied")" || return 1
  fi
  if [ -n "$refused" ]; then
    log "refusing non-additive ledger migrations; the previous revision must keep working on this schema if the deploy rolls back:"
    echo "$refused" >&2
    log "ship only CREATE and ALTER TABLE ... ADD statements, or list each tag in packages/ledger/drizzle-ledger/breaking.json with the reason"
    return 1
  fi
  (cd "$ROOT" && bun install --frozen-lockfile --ignore-scripts >/dev/null)
  (cd "$ROOT/packages/db" && DATABASE_URL="$url" MIGRATIONS_FOLDER="$MIGRATIONS_DIR" bun -e "$LEDGER_MIGRATOR") || return 1
  (cd "$ROOT" && DATABASE_URL="$url" bun run --cwd packages/ledger db:reproject)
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
  local account registry tag image arn snapshot previous origin operation
  trap 'exit 130' INT TERM
  account="$(aws_ sts get-caller-identity --query Account --output text)"
  registry="${account}.dkr.ecr.${REGION}.amazonaws.com"
  tag="$(revision)"
  image="${registry}/${APP}:${tag}"
  arn="$(service_arn)"
  if [ -z "$arn" ] || [ "$arn" = None ]; then
    fail "App Runner service $APP not found; run infra/ledger/bootstrap.sh first"
  fi
  snapshot="$(service_config "$arn")"
  previous="$(jq -r .source.ImageRepository.ImageIdentifier <<<"$snapshot")"
  API_URL="https://$(jq -r .url <<<"$snapshot")"
  origin="${API_ORIGIN:-$API_URL}"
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
  if [ -z "$operation" ] || [ "$operation" = None ]; then
    fail "App Runner started no update for $tag"
  fi
  log "update operation $operation"
  if wait_for_operation "$arn" "$operation" && healthy_at "$tag"; then
    log "deployed $tag"
    prune_images "$tag ${previous##*:}"
    return 0
  fi

  if [ "$ROLLBACK_ON_FAILURE" = 1 ]; then
    log "restoring the previous configuration ($previous)"
    operation="$(restore_service "$arn" "$snapshot")"
    if wait_for_operation "$arn" "$operation" && healthy_at "${previous##*:}"; then
      log "rolled back to ${previous##*:}"
    else
      log "rollback did not come back healthy; check the App Runner console"
    fi
  fi
  fail "deploy of $tag failed"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
