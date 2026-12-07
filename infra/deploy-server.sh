#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-2}"
APP="${APP:-avazal-server}"
SECRETS_PREFIX="${SECRETS_PREFIX:-avazal/server/core}"
LEDGER_SECRETS_PREFIX="${LEDGER_SECRETS_PREFIX:-avazal/ledger}"
LEDGER_MIGRATOR_PARAMETER="${LEDGER_MIGRATOR_PARAMETER:-/avazal/ledger-migrator/DATABASE_URL}"
LEDGER_KEYS_ROLE="${LEDGER_KEYS_ROLE:-avazal-ledger-keys}"
DATA_KEY_ALIAS="${DATA_KEY_ALIAS:-alias/avazal-data}"
API_URL="${API_URL:-https://api.avazal.com}"
PLATFORM="${PLATFORM:-linux/amd64}"
DOCKERFILE="${DOCKERFILE:-apps/server/Dockerfile}"
SKIP_BUILD="${SKIP_BUILD:-0}"
SKIP_MIGRATE="${SKIP_MIGRATE:-0}"
SKIP_SECRETS="${SKIP_SECRETS:-0}"
ROLLBACK_ON_FAILURE="${ROLLBACK_ON_FAILURE:-1}"
PROVISION_RETRIES="${PROVISION_RETRIES:-5}"
PROVISION_RETRY_SECONDS="${PROVISION_RETRY_SECONDS:-120}"
PROVISION_FAILURE_SECONDS="${PROVISION_FAILURE_SECONDS:-35}"
KEEP_IMAGES="${KEEP_IMAGES:-10}"
LOG_RETENTION_DAYS="${LOG_RETENTION_DAYS:-30}"
INSTANCE_ROOM_WAIT="${INSTANCE_ROOM_WAIT:-900}"
INSTANCE_CPU="${INSTANCE_CPU:-1024}"
INSTANCE_MEMORY="${INSTANCE_MEMORY:-2048}"
HEALTH_CHECK='{"Protocol":"HTTP","Path":"/healthz","Interval":5,"Timeout":5,"HealthyThreshold":1,"UnhealthyThreshold":12}'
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
LEDGER_MIGRATOR="${MIGRATOR/process.env.MIGRATIONS_FOLDER/process.env.MIGRATIONS_FOLDER, migrationsSchema: \"drizzle\", migrationsTable: \"__ledger_migrations\"}"
LEDGER_MIGRATIONS="${LEDGER_MIGRATIONS:-$ROOT/packages/ledger/drizzle-ledger}"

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

journal_through() {
  local count="$1" folder
  log "applying migrations through $(jq -r --argjson count "$count" '.entries[$count - 1].tag' "$JOURNAL")"
  folder="$(mktemp -d)"
  cp -R "$MIGRATIONS_DIR/." "$folder"
  jq --argjson count "$count" '.entries |= .[:$count]' "$JOURNAL" >"$folder/meta/_journal.json"
  echo "$folder"
}

run_migrator() {
  local url="$1" migrator="$2" count="$3" folder
  folder="$(journal_through "$count")"
  (cd "$ROOT/packages/db" && DATABASE_URL="$url" MIGRATIONS_FOLDER="$folder" bun -e "$migrator") \
    || { rm -rf "$folder"; return 1; }
  rm -rf "$folder"
}

migrate_to() {
  local count="$1" applied url
  applied="$(applied_migrations)" || return 1
  [ "$applied" -lt "$count" ] || return 0
  url="$(direct_database_url)" || return 1
  run_migrator "$url" "$MIGRATOR" "$count" || return 1
  applied="$(applied_migrations)" || return 1
  if [ "$applied" != "$count" ]; then
    log "migrations incomplete: $applied of $count applied"
    return 1
  fi
}

ledger_journal() {
  MIGRATIONS_DIR="$LEDGER_MIGRATIONS" JOURNAL="$LEDGER_MIGRATIONS/meta/_journal.json" \
    BREAKING_ACCEPTED="$LEDGER_MIGRATIONS/breaking.json" "$@"
}

applied_ledger_migrations() {
  if [ "$(psql "$1" -XAtc "select to_regclass('drizzle.__ledger_migrations') is null")" = t ]; then
    echo 0
    return
  fi
  psql "$1" -XAtc 'select count(*) from drizzle.__ledger_migrations'
}

ledger_database_url() {
  aws_ ssm get-parameter --name "$LEDGER_MIGRATOR_PARAMETER" --with-decryption \
    --query Parameter.Value --output text
}

refuse_ahead() {
  local name="$1" applied="$2" known="$3"
  [[ "$applied" =~ ^[0-9]+$ ]] || fail "could not read the applied $name migrations; nothing changed"
  [ "$applied" -le "$known" ] \
    || fail "the database has $applied $name migrations but this commit's journal has $known; the database is ahead of the image, so deploy a commit that contains them"
}

ledger_migrate_to() {
  local url="$1" count="$2"
  [ "$(applied_ledger_migrations "$url")" -lt "$count" ] || return 0
  ledger_journal run_migrator "$url" "$LEDGER_MIGRATOR" "$count"
}

migrate_ledger() {
  local url="$1" applied refused before
  applied="$(applied_ledger_migrations "$url")" || return 1
  [[ "$applied" =~ ^[0-9]+$ ]] || { log "unexpected ledger migration count: $applied"; return 1; }
  refused=""
  before="$(ledger_journal migration_count)"
  if [ "$applied" = 0 ]; then
    log "fresh ledger schema; applying every migration"
  else
    refused="$(ledger_journal non_additive_migrations "$applied")" || return 1
  fi
  if [ -n "$refused" ]; then
    log "refusing non-additive ledger migrations; the previous revision must keep working on this schema if the deploy rolls back:"
    echo "$refused" >&2
    log "ship only CREATE and ALTER TABLE ... ADD statements, or list each tag in packages/ledger/drizzle-ledger/breaking.json with the reason"
    return 1
  fi
  [ "$applied" = 0 ] || before="$(ledger_journal before_update_count "$applied")" || return 1
  (cd "$ROOT" && bun install --frozen-lockfile --ignore-scripts >/dev/null)
  ledger_migrate_to "$url" "$before" || return 1
  (cd "$ROOT" && DATABASE_URL="$url" bun run --cwd packages/ledger db:reproject)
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

parameter_secrets() {
  local path="$1" key="$2"
  aws_ ssm get-parameters-by-path --path "/${path}/" \
    --query 'Parameters[].{name: Name, arn: ARN}' --output json \
    | jq -c --arg prefix "/${path}/" --arg key "$key" '
      map((.name | ltrimstr($prefix)) as $name | {exact: ($name | startswith($key)),
        key: (if ($name | startswith($key)) then $name else $key + $name end), value: .arn})
      | sort_by(.exact) | map({key, value}) | from_entries'
}

server_secrets() {
  local core ledger
  core="$(parameter_secrets "$SECRETS_PREFIX" "")" && ledger="$(parameter_secrets "$LEDGER_SECRETS_PREFIX" LEDGER_)" \
    || { log "could not list the secret parameters"; return 1; }
  jq -cn --argjson core "$core" --argjson ledger "$ledger" '$core + $ledger | del(.LEDGER_BETTER_AUTH_SECRET)'
}

sync_secrets() {
  if [ "$SKIP_SECRETS" = 1 ]; then
    log "secrets sync from Infisical skipped"
    return
  fi
  bash "$ROOT/infra/infisical-to-ssm.sh" || fail "could not sync secrets from Infisical; $APP not updated"
}

start_command() {
  git -C "$ROOT" show "$1:$DOCKERFILE" 2>/dev/null \
    | sed -n 's/^CMD //p' | tail -n 1 | jq -r 'join(" ")' 2>/dev/null
}

with_image() {
  jq --arg image "$1" --arg key "$2" --argjson secrets "$3" --arg start "$4" --arg ledger_role "$5" \
    --arg managed ":parameter/(${SECRETS_PREFIX}|${LEDGER_SECRETS_PREFIX})/[^/]+\$" '
    .ImageRepository.ImageIdentifier = $image
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentSecrets |=
        ((. // {}) | with_entries(select(.value | test($managed) | not))) + $secrets
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables |=
        ((. // {}) | with_entries(select(.key as $name | $secrets | has($name) | not)))
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.DATA_KMS_KEY_ID = $key
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.LEDGER_DATA_KMS_ROLE_ARN = $ledger_role
    | .ImageRepository.ImageConfiguration.RuntimeEnvironmentVariables.WORKER_ENABLED = "true"
    | if $start == "" then . else .ImageRepository.ImageConfiguration.StartCommand = $start end
    | del(.CodeRepository)'
}

update_service() {
  local arn="$1" image="$2" data_key="$3" ledger_role="$4" start secrets source instance
  start="$(start_command "${image##*:}")" || start=""
  if [ -z "$start" ]; then
    if git -C "$ROOT" cat-file -e "${image##*:}^{commit}" 2>/dev/null; then
      log "no CMD in $DOCKERFILE at ${image##*:}; keeping the service's start command"
    else
      log "${image##*:} is not in this checkout; keeping the service's start command"
    fi
  fi
  secrets="$(server_secrets)" || return 1
  source="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.SourceConfiguration --output json \
    | with_image "$image" "$data_key" "$secrets" "$start" "$ledger_role")"
  instance="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.InstanceConfiguration --output json \
    | jq -c --arg cpu "$INSTANCE_CPU" --arg memory "$INSTANCE_MEMORY" '.Cpu = $cpu | .Memory = $memory')"
  aws_ apprunner update-service --service-arn "$arn" --source-configuration "$source" \
    --health-check-configuration "$HEALTH_CHECK" --instance-configuration "$instance" --query OperationId --output text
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
      && echo "$body" | jq --exit-status --arg tag "$tag" \
        '.ok == true and .revision == $tag and .ledger.revision == $tag' >/dev/null; then
      log "healthy on $API_URL: $body"
      return 0
    fi
    sleep 15
  done
  log "not healthy on $API_URL at $tag: ${body:-no response}"
  return 1
}

wait_until_idle() {
  local arn="$1" status
  for _ in $(seq 1 120); do
    status="$(aws_ apprunner describe-service --service-arn "$arn" --query Service.Status --output text)"
    [ "$status" = OPERATION_IN_PROGRESS ] || return 0
    sleep 10
  done
  log "$APP is still running another operation after 20 minutes"
  return 1
}

max_instances() {
  local config
  config="$(aws_ apprunner describe-service --service-arn "$1" \
    --query Service.AutoScalingConfigurationSummary.AutoScalingConfigurationArn --output text)" || return 1
  aws_ apprunner describe-auto-scaling-configuration --auto-scaling-configuration-arn "$config" \
    --query AutoScalingConfiguration.MaxSize --output text
}

live_instances() {
  aws_ logs filter-log-events --log-group-name "/aws/apprunner/${1#*:service/}/application" \
    --start-time "$((($(date +%s) - 120) * 1000))" --query 'events[].logStreamName' --output text \
    | tr '\t' '\n' | sed '/^$/d;/^None$/d' | sort -u | wc -l
}

wait_for_instance_room() {
  local arn="$1" max live
  max="$(max_instances "$arn")" || { log "could not read the auto scaling maximum"; return 0; }
  for _ in $(seq 1 $((INSTANCE_ROOM_WAIT / 15))); do
    live="$(live_instances "$arn")" || { log "could not count live instances"; return 0; }
    [ "$live" -gt "$max" ] || return 0
    log "$live instances still logging (max $max); waiting for retiring instances to stop"
    sleep 15
  done
  log "instances still above max $max after ${INSTANCE_ROOM_WAIT}s; deploying anyway"
}

operation_window() {
  local started ended
  read -r started ended < <(aws_ apprunner list-operations --service-arn "$1" \
    --query "OperationSummaryList[?Id=='$2'] | [0].[StartedAt, EndedAt]" --output text)
  echo "$(date -d "$started" +%s) $(date -d "$ended" +%s)"
}

service_events() {
  aws_ logs get-log-events --log-group-name "/aws/apprunner/${APP}/${1##*/}/service" --log-stream-name events \
    --start-time "$(($2 * 1000))" --end-time "$((($3 + 10) * 1000))" \
    --query 'events[].message' --output text 2>/dev/null | tr '\t' '\n'
}

failed_before_start() {
  grep -q "Provisioning instances" <<<"$1" && ! grep -q "Performing health check" <<<"$1"
}

provisioning_failed() {
  local arn="$1" operation="$2" started ended events
  read -r started ended < <(operation_window "$arn" "$operation") && [ -n "$ended" ] || return 1
  if events="$(service_events "$arn" "$started" "$ended")" && [ -n "$events" ]; then
    log "App Runner events for $operation:"
    echo "$events" >&2
    failed_before_start "$events"
    return
  fi
  log "could not read App Runner events for $operation; it failed after $((ended - started))s"
  [ $((ended - started)) -lt "$PROVISION_FAILURE_SECONDS" ]
}

roll_to() {
  local arn="$1" image="$2" operation delay attempt=0
  while :; do
    wait_until_idle "$arn" || return 1
    wait_for_instance_room "$arn"
    operation="$(update_service "$@")" || return 1
    if [ -z "$operation" ] || [ "$operation" = None ]; then
      if [ "$(current_image "$arn")" = "$image" ]; then
        log "App Runner started no update; the service already runs ${image##*:}"
        return 0
      fi
      log "App Runner started no update for ${image##*:}"
      return 1
    fi
    log "update operation $operation"
    wait_for_operation "$arn" "$operation" && return 0
    [ "$attempt" -lt "$PROVISION_RETRIES" ] && provisioning_failed "$arn" "$operation" || return 1
    attempt=$((attempt + 1))
    delay=$((attempt * PROVISION_RETRY_SECONDS))
    log "App Runner could not provision an instance before starting the container; retry $attempt of $PROVISION_RETRIES in ${delay}s"
    sleep "$delay"
  done
}

roll_back() {
  local arn="$1" previous="$2" data_key="$3" ledger_role="$4"
  if [ -z "$WORKER_STOPPED_ON" ] && [ "$(current_image "$arn")" = "$previous" ]; then
    log "App Runner kept serving ${previous##*:}; no rollback needed"
    return 0
  fi
  log "rolling back to $previous"
  if roll_to "$arn" "$previous" "$data_key" "$ledger_role"; then
    WORKER_STOPPED_ON=""
  else
    log "rollback operation did not succeed; check the App Runner console"
  fi
}

main() {
  local account registry tag image arn previous data_key ledger_role ledger_url operation applied before total
  trap restore_worker EXIT
  trap 'exit 130' INT TERM
  account="$(aws_ sts get-caller-identity --query Account --output text)"
  registry="${account}.dkr.ecr.${REGION}.amazonaws.com"
  tag="$(revision)"
  image="${registry}/${APP}:${tag}"
  arn="$(service_arn)"
  [ -n "$arn" ] && [ "$arn" != "None" ] || fail "App Runner service $APP not found"
  sync_secrets
  previous="$(current_image "$arn")"
  data_key="$(aws_ kms describe-key --key-id "$DATA_KEY_ALIAS" --query KeyMetadata.Arn --output text)"
  ledger_role="arn:aws:iam::${account}:role/${LEDGER_KEYS_ROLE}"
  applied="$(applied_migrations)"
  total="$(migration_count)"
  refuse_ahead Workspace "$applied" "$total"
  ledger_url="$(ledger_database_url)"
  [ -z "${GITHUB_ACTIONS:-}" ] || echo "::add-mask::$ledger_url"
  refuse_ahead Ledger "$(applied_ledger_migrations "$ledger_url")" "$(ledger_journal migration_count)"
  if [ "$SKIP_MIGRATE" = 1 ]; then
    log "migrations skipped"
  else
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

  if [ "$SKIP_MIGRATE" != 1 ]; then
    migrate_ledger "$ledger_url" || fail "ledger migrations failed; $tag is not deployed"
  fi

  if [ "$SKIP_MIGRATE" != 1 ] && [ "$applied" != "$total" ]; then
    (cd "$ROOT" && bun install --frozen-lockfile --ignore-scripts >/dev/null)
    quiesce_worker "$arn" "$applied" "$before"
    migrate_to "$before" || fail "migrations failed; $tag is not deployed"
  fi

  if roll_to "$arn" "$image" "$data_key" "$ledger_role" && healthy_at "$tag"; then
    WORKER_STOPPED_ON=""
    log "deployed $tag"
    prune_images "$tag ${previous##*:}"
    echo "previous image: $previous" >&2
    if [ "$SKIP_MIGRATE" != 1 ]; then
      { migrate_to "$total" && ledger_migrate_to "$ledger_url" "$(ledger_journal migration_count)"; } \
        || fail "$tag is serving, but the migrations after it did not apply; rerun with SKIP_BUILD=1 REVISION=$tag"
    fi
    return 0
  fi

  if [ "$ROLLBACK_ON_FAILURE" = 1 ] && [ "$previous" != "$image" ]; then
    roll_back "$arn" "$previous" "$data_key" "$ledger_role"
  fi
  fail "deploy of $tag failed"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
