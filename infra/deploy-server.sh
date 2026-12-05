#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-2}"
APP="${APP:-avazal-server}"
SECRETS_PREFIX="${SECRETS_PREFIX:-avazal/server/core}"
DATA_KEY_ALIAS="${DATA_KEY_ALIAS:-alias/avazal-data}"
API_URL="${API_URL:-https://api.avazal.com}"
PLATFORM="${PLATFORM:-linux/amd64}"
DOCKERFILE="${DOCKERFILE:-apps/server/Dockerfile}"
SKIP_BUILD="${SKIP_BUILD:-0}"
SKIP_MIGRATE="${SKIP_MIGRATE:-0}"
ROLLBACK_ON_FAILURE="${ROLLBACK_ON_FAILURE:-1}"
KEEP_IMAGES="${KEEP_IMAGES:-10}"
LOG_RETENTION_DAYS="${LOG_RETENTION_DAYS:-30}"
HEALTH_CHECK='{"Protocol":"HTTP","Path":"/healthz","Interval":5,"Timeout":5,"HealthyThreshold":1,"UnhealthyThreshold":6}'
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKER_STOPPED_ON=""
MIGRATOR='import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await migrate(drizzle(client), { migrationsFolder: process.env.MIGRATIONS_FOLDER });
} finally {
  await client.end();
}'

source "$ROOT/infra/migrations.sh"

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
    -f "$ROOT/$DOCKERFILE" -t "$image" "$ROOT"
  docker push "$image"
}

secret_value() {
  aws_ ssm get-parameter --name "/${SECRETS_PREFIX}/$1" --with-decryption \
    --query Parameter.Value --output text 2>/dev/null \
    || aws_ secretsmanager get-secret-value --secret-id "${SECRETS_PREFIX}/$1" --query SecretString --output text
}

direct_database_url() {
  local url
  url="$(secret_value DATABASE_URL)" || return 1
  [ -n "$url" ] || { log "DATABASE_URL is empty"; return 1; }
  echo "${url/-pooler./.}"
}

applied_migrations() {
  local url missing count
  url="$(direct_database_url)" || return 1
  missing="$(psql "$url" -XAtc "select to_regclass('drizzle.__drizzle_migrations') is null")" || return 1
  if [ "$missing" = t ]; then
    echo 0
    return
  fi
  count="$(psql "$url" -XAtc 'select count(*) from drizzle.__drizzle_migrations')" || return 1
  [[ "$count" =~ ^[0-9]+$ ]] || { log "unexpected migration count: $count"; return 1; }
  echo "$count"
}

migrate_to() {
  local count="$1" folder applied url
  applied="$(applied_migrations)" || return 1
  [ "$applied" -lt "$count" ] || return 0
  url="$(direct_database_url)" || return 1
  log "applying migrations through $(jq -r --argjson count "$count" '.entries[$count - 1].tag' "$JOURNAL")"
  folder="$(mktemp -d)"
  cp -R "$MIGRATIONS_DIR/." "$folder"
  jq --argjson count "$count" '.entries |= .[:$count]' "$JOURNAL" >"$folder/meta/_journal.json"
  (cd "$ROOT/packages/db" && DATABASE_URL="$url" MIGRATIONS_FOLDER="$folder" bun -e "$MIGRATOR") \
    || { rm -rf "$folder"; return 1; }
  rm -rf "$folder"
  applied="$(applied_migrations)" || return 1
  if [ "$applied" != "$count" ]; then
    log "migrations incomplete: $applied of $count applied"
    return 1
  fi
}

pending_data_loss() {
  local from="${1:-$(applied_migrations)}" to="${2:-$(migration_count)}"
  jq -r --argjson from "$from" --argjson to "$to" --slurpfile loss "$MIGRATIONS_DIR/data-loss.json" \
    '.entries[$from:$to][] | .tag | select($loss[0][.] != null)' "$JOURNAL"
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
  lossy="$(pending_data_loss "$2" "$3")"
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
  aws_ ssm get-parameters-by-path --path "/${SECRETS_PREFIX}/" \
    --query 'Parameters[].{name: Name, arn: ARN}' --output json \
    | jq -c --arg prefix "/${SECRETS_PREFIX}/" 'map({key: (.name | ltrimstr($prefix)), value: .arn}) | from_entries' \
    || { log "could not list /${SECRETS_PREFIX} parameters; keeping the service's secret references"; echo '{}'; }
}

start_command() {
  git -C "$ROOT" show "$1:$DOCKERFILE" 2>/dev/null \
    | sed -n 's/^CMD //p' | tail -n 1 | jq -r 'join(" ")' 2>/dev/null
}

with_image() {
  jq --arg image "$1" --arg key "$2" --argjson secrets "$3" --arg start "$4" '
    .ImageRepository.ImageIdentifier = $image
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets =
        ($secrets + (.ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets // {}))
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.DATA_KMS_KEY_ID = $key
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.WORKER_ENABLED = "true"
    | if $start == "" then . else .ImageRepository.ImageConfiguration.StartCommand = $start end
    | del(.CodeRepository)'
}

update_service() {
  local arn="$1" image="$2" data_key="$3" start source
  start="$(start_command "${image##*:}")" || start=""
  [ -n "$start" ] || log "no CMD in $DOCKERFILE at ${image##*:}; keeping the service's start command"
  source="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.SourceConfiguration --output json \
    | with_image "$image" "$data_key" "$(server_secrets)" "$start")"
  aws_ apprunner update-service --service-arn "$arn" --source-configuration "$source" \
    --health-check-configuration "$HEALTH_CHECK" --query OperationId --output text
}

ensure_log_retention() {
  local groups group
  groups="$(aws_ logs describe-log-groups --log-group-name-prefix "/aws/apprunner/${APP}/" \
    --query "logGroups[?retentionInDays != \`${LOG_RETENTION_DAYS}\`].logGroupName" --output text)" \
    || { log "could not list App Runner log groups"; return 0; }
  for group in $groups; do
    if aws_ logs put-retention-policy --log-group-name "$group" --retention-in-days "$LOG_RETENTION_DAYS"; then
      log "log group $group keeps $LOG_RETENTION_DAYS days"
    else
      log "could not set retention on $group"
    fi
  done
}

ensure_image_lifecycle() {
  local desired current
  desired="$(jq -cn --argjson keep "$KEEP_IMAGES" '{rules: [
    {rulePriority: 1, description: "expire untagged",
      selection: {tagStatus: "untagged", countType: "sinceImagePushed", countUnit: "days", countNumber: 1},
      action: {type: "expire"}},
    {rulePriority: 2, description: ("keep " + ($keep | tostring)),
      selection: {tagStatus: "any", countType: "imageCountMoreThan", countNumber: $keep},
      action: {type: "expire"}}
  ]}')"
  current="$(aws_ ecr get-lifecycle-policy --repository-name "$APP" --query lifecyclePolicyText --output text 2>/dev/null || echo '{}')"
  if [ "$(jq -cS . <<<"$current")" = "$(jq -cS . <<<"$desired")" ]; then
    return 0
  fi
  if aws_ ecr put-lifecycle-policy --repository-name "$APP" --lifecycle-policy-text "$desired" >/dev/null; then
    log "ECR lifecycle keeps $KEEP_IMAGES images"
  else
    log "could not set the ECR lifecycle policy"
  fi
}

stale_images() {
  jq -c --argjson keep "$KEEP_IMAGES" --arg pinned "$1" '
    ($pinned | split(" ")) as $tags
    | .imageDetails | sort_by(.imagePushedAt) | reverse | .[$keep:]
    | map(select(any(.imageTags[]?; . as $tag | $tags | index($tag)) | not) | {imageDigest})
    | .[:100]'
}

prune_images() {
  local stale
  stale="$(aws_ ecr describe-images --repository-name "$APP" --output json | stale_images "$1")" \
    || { log "could not list ECR images"; return 0; }
  [ "$stale" != "[]" ] || return 0
  if aws_ ecr batch-delete-image --repository-name "$APP" --image-ids "$stale" >/dev/null; then
    log "pruned $(jq length <<<"$stale") images older than the newest $KEEP_IMAGES"
  else
    log "could not prune old ECR images"
  fi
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
  local account registry tag image arn previous data_key operation applied before total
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
  if [ "$SKIP_MIGRATE" = 1 ]; then
    log "migrations skipped"
  else
    applied="$(applied_migrations)"
    total="$(migration_count)"
    before="$(before_update_count "$applied")" || fail "nothing changed; $tag is not deployed"
  fi
  log "deploying $image (previous $previous)"
  ensure_log_retention
  ensure_image_lifecycle

  if [ "$SKIP_BUILD" = 1 ]; then
    image_exists "$tag" || fail "image tag $tag is not in ECR"
  else
    build_and_push "$registry" "$image" "$tag"
  fi

  if [ "$SKIP_MIGRATE" != 1 ] && [ "$applied" != "$total" ]; then
    (cd "$ROOT" && bun install --frozen-lockfile --ignore-scripts >/dev/null)
    quiesce_worker "$arn" "$applied" "$before"
    migrate_to "$before" || fail "migrations failed; $tag is not deployed"
  fi

  operation="$(update_service "$arn" "$image" "$data_key")"
  [ -n "$operation" ] && [ "$operation" != None ] || fail "App Runner started no update for $tag"
  log "update operation $operation"
  if wait_for_operation "$arn" "$operation" && healthy_at "$tag"; then
    WORKER_STOPPED_ON=""
    log "deployed $tag"
    prune_images "$tag ${previous##*:}"
    echo "previous image: $previous" >&2
    if [ "$SKIP_MIGRATE" != 1 ] && [ "$before" != "$total" ]; then
      migrate_to "$total" \
        || fail "$tag is serving, but the migrations after it did not apply; rerun with SKIP_BUILD=1 REVISION=$tag"
    fi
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
