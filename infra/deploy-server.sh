#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-2}"
APP="${APP:-avazal-server}"
SECRETS_PREFIX="${SECRETS_PREFIX:-avazal/server/core}"
DATA_KEY_ALIAS="${DATA_KEY_ALIAS:-alias/avazal-data}"
API_URL="${API_URL:-https://api.avazal.com}"
PLATFORM="${PLATFORM:-linux/amd64}"
SKIP_BUILD="${SKIP_BUILD:-0}"
SKIP_MIGRATE="${SKIP_MIGRATE:-0}"
ROLLBACK_ON_FAILURE="${ROLLBACK_ON_FAILURE:-1}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKER_STOPPED_ON=""

aws_() {
  aws --region "$REGION" "$@"
}

log() {
  echo "deploy: $*" >&2
}

fail() {
  echo "deploy: $*" >&2
  exit 1
}

revision() {
  if [ -n "${REVISION:-}" ]; then
    echo "$REVISION"
    return
  fi
  if [ -n "$(git -C "$ROOT" status --porcelain)" ]; then
    fail "working tree is dirty; commit first or pass REVISION with SKIP_BUILD=1"
  fi
  git -C "$ROOT" rev-parse HEAD
}

service_arn() {
  aws_ apprunner list-services \
    --query "ServiceSummaryList[?ServiceName=='$APP'].ServiceArn | [0]" --output text
}

image_exists() {
  aws_ ecr describe-images --repository-name "$APP" --image-ids "imageTag=$1" >/dev/null 2>&1
}

build_and_push() {
  local registry="$1" image="$2" tag="$3"
  if image_exists "$tag"; then
    log "image $image already in ECR"
    return
  fi
  aws_ ecr get-login-password | docker login --username AWS --password-stdin "$registry" >/dev/null
  docker build --platform "$PLATFORM" --build-arg BUILD_REVISION="$tag" \
    -f "$ROOT/apps/server/Dockerfile" -t "$image" "$ROOT"
  docker push "$image"
}

direct_database_url() {
  aws_ secretsmanager get-secret-value --secret-id "${SECRETS_PREFIX}/DATABASE_URL" \
    --query SecretString --output text | sed 's/-pooler\././'
}

migrate() {
  log "applying migrations"
  (cd "$ROOT" && bun install --frozen-lockfile --ignore-scripts >/dev/null)
  (cd "$ROOT" && DATABASE_URL="$(direct_database_url)" bun run db:migrate)
  local applied expected
  applied="$(psql "$(direct_database_url)" -XAtc 'select count(*) from drizzle.__drizzle_migrations')"
  expected="$(jq '.entries | length' "$ROOT/packages/db/drizzle/meta/_journal.json")"
  if [ "$applied" != "$expected" ]; then
    log "migrations incomplete: $applied of $expected applied"
    return 1
  fi
}

pending_data_loss() {
  local applied
  applied="$(psql "$(direct_database_url)" -XAtc 'select count(*) from drizzle.__drizzle_migrations')"
  jq -r --argjson applied "$applied" --slurpfile loss "$ROOT/packages/db/drizzle/data-loss.json" \
    '.entries[$applied:][] | .tag | select($loss[0][.] != null)' "$ROOT/packages/db/drizzle/meta/_journal.json"
}

set_worker() {
  local arn="$1" enabled="$2" source
  source="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.SourceConfiguration --output json \
    | jq --arg enabled "$enabled" '.ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.WORKER_ENABLED = $enabled | del(.CodeRepository)')"
  aws_ apprunner update-service --service-arn "$arn" --source-configuration "$source" \
    --query OperationId --output text
}

quiesce_worker() {
  local arn="$1" lossy operation
  lossy="$(pending_data_loss)"
  if [ -z "$lossy" ]; then
    return
  fi
  log "pending migrations rewrite data ($(echo "$lossy" | tr '\n' ' ')); stopping the running worker first"
  WORKER_STOPPED_ON="$arn"
  operation="$(set_worker "$arn" false)"
  wait_for_operation "$arn" "$operation" || fail "could not stop the worker before migrating"
}

restore_worker() {
  local operation
  [ -n "$WORKER_STOPPED_ON" ] || return 0
  log "turning the worker back on"
  if operation="$(set_worker "$WORKER_STOPPED_ON" true)" && wait_for_operation "$WORKER_STOPPED_ON" "$operation"; then
    return 0
  fi
  log "could not turn the worker back on; set WORKER_ENABLED=true on $APP"
}

current_image() {
  aws_ apprunner describe-service --service-arn "$1" \
    --query Service.SourceConfiguration.ImageRepository.ImageIdentifier --output text
}

server_secrets() {
  aws_ secretsmanager list-secrets --filters "Key=name,Values=${SECRETS_PREFIX}/" \
    --query 'SecretList[].{name: Name, arn: ARN}' --output json \
    | jq -c --arg prefix "${SECRETS_PREFIX}/" 'map({key: (.name | ltrimstr($prefix)), value: .arn}) | from_entries' \
    || { log "could not list ${SECRETS_PREFIX} secrets; keeping the service's secret references"; echo '{}'; }
}

update_service() {
  local arn="$1" image="$2" data_key="$3" source
  source="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.SourceConfiguration --output json \
    | jq --arg image "$image" --arg key "$data_key" --argjson secrets "$(server_secrets)" '
        .ImageRepository.ImageIdentifier = $image
        | .ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets =
            ($secrets + (.ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets // {}))
        | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.DATA_KMS_KEY_ID = $key
        | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.WORKER_ENABLED = "true"
        | del(.CodeRepository)')"
  aws_ apprunner update-service --service-arn "$arn" --source-configuration "$source" \
    --query OperationId --output text
}

wait_for_operation() {
  local arn="$1" operation="$2" status
  for _ in $(seq 1 120); do
    status="$(aws_ apprunner list-operations --service-arn "$arn" \
      --query "OperationSummaryList[?Id=='$operation'].Status | [0]" --output text)"
    case "$status" in
      SUCCEEDED) return 0 ;;
      FAILED | ROLLBACK_SUCCEEDED | ROLLBACK_FAILED | ROLLBACK_IN_PROGRESS)
        log "operation $operation $status"
        return 1
        ;;
    esac
    sleep 10
  done
  log "operation $operation still $status after 20 minutes"
  return 1
}

healthy_at() {
  local tag="$1" body
  for _ in $(seq 1 20); do
    if body="$(curl --fail --silent --show-error --max-time 15 "$API_URL/healthz/deep")" \
      && echo "$body" | jq --exit-status --arg tag "$tag" '.ok == true and .revision == $tag' >/dev/null; then
      log "healthy: $body"
      return 0
    fi
    sleep 15
  done
  log "not healthy at $tag: ${body:-no response}"
  return 1
}

roll_back() {
  local arn="$1" previous="$2" data_key="$3" operation
  log "rolling back to $previous"
  operation="$(update_service "$arn" "$previous" "$data_key")"
  if wait_for_operation "$arn" "$operation"; then
    WORKER_STOPPED_ON=""
  else
    log "rollback operation did not succeed; check the App Runner console"
  fi
}

main() {
  local account registry tag image arn previous data_key operation
  trap restore_worker EXIT
  trap 'exit 130' INT TERM
  account="$(aws_ sts get-caller-identity --query Account --output text)"
  registry="${account}.dkr.ecr.${REGION}.amazonaws.com"
  tag="$(revision)"
  image="${registry}/${APP}:${tag}"
  arn="$(service_arn)"
  [ -n "$arn" ] && [ "$arn" != "None" ] || fail "App Runner service $APP not found"
  previous="$(current_image "$arn")"
  data_key="$(aws_ kms describe-key --key-id "$DATA_KEY_ALIAS" --query KeyMetadata.Arn --output text)"
  log "deploying $image (previous $previous)"

  if [ "$SKIP_BUILD" = 1 ]; then
    image_exists "$tag" || fail "image tag $tag is not in ECR"
  else
    build_and_push "$registry" "$image" "$tag"
  fi

  if [ "$SKIP_MIGRATE" = 1 ]; then
    log "migrations skipped"
  else
    quiesce_worker "$arn"
    migrate
  fi

  operation="$(update_service "$arn" "$image" "$data_key")"
  [ -n "$operation" ] && [ "$operation" != None ] || fail "App Runner started no update for $tag"
  log "update operation $operation"
  if wait_for_operation "$arn" "$operation" && healthy_at "$tag"; then
    WORKER_STOPPED_ON=""
    log "deployed $tag"
    echo "previous image: $previous" >&2
    return 0
  fi

  if [ "$ROLLBACK_ON_FAILURE" = 1 ] && [ "$previous" != "$image" ]; then
    roll_back "$arn" "$previous" "$data_key"
  fi
  fail "deploy of $tag failed"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
