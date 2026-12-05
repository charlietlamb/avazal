#!/usr/bin/env bash
set -euo pipefail

LEDGER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$LEDGER/deploy.sh"
source "$LEDGER/../server.sh"

SERVER_SECRETS_PREFIX="${SERVER_SECRETS_PREFIX:-avazal/server/core}"
INSTANCE_ROLE="${INSTANCE_ROLE:-${APP}-instance}"
ACCESS_ROLE="${ACCESS_ROLE:-${APP}-ecr-access}"
CI_USER="${CI_USER:-avazal-ci}"
LEDGER_QUEUE="${LEDGER_QUEUE:-ledger-wake}"
LEDGER_DLQ="${LEDGER_DLQ:-ledger-wake-dlq}"
LEDGER_PORT=3200
LEDGER_CPU="1 vCPU"
LEDGER_MEMORY="2 GB"
SCOPE_PATTERN="ledger:*"

parameter_exists() {
  aws_ ssm get-parameter --name "$1" --query Parameter.Name --output text >/dev/null 2>&1
}

put_secret() {
  local name="$1" file="$2"
  change ssm put-parameter --name "$name" --type SecureString --tier Standard --overwrite \
    --value "file://$file" >/dev/null
}

ensure_secret() {
  local name="/${SECRETS_PREFIX}/$1" source="$2"
  if parameter_exists "$name"; then
    note "parameter $name"
    return
  fi
  "$source" >"$VALUES/$1"
  put_secret "$name" "$VALUES/$1"
}

random_secret() {
  openssl rand -hex 32 | tr -d '\n'
}

server_auth_secret() {
  SECRETS_PREFIX="$SERVER_SECRETS_PREFIX" secret_value BETTER_AUTH_SECRET | tr -d '\n'
}

ensure_repository() {
  if aws_ ecr describe-repositories --repository-names "$APP" >/dev/null 2>&1; then
    note "repository $APP"
    return
  fi
  change ecr create-repository --repository-name "$APP" \
    --image-scanning-configuration scanOnPush=true >/dev/null
}

with_role() {
  local url="$1" role="$2" password="$3"
  echo "${url%%://*}://${role}:${password}@${url#*@}"
}

ensure_database_role() {
  local admin="$1" role="$2" name="$3" base="$4" password
  if parameter_exists "$name"; then
    note "database role $role ($name)"
    return
  fi
  if [ "$DRY_RUN" = 1 ]; then
    note "dry run: would set the $role password and store it in $name"
    return
  fi
  password="$(random_secret)"
  psql "$admin" -Xq -v role="$role" -v password="$password" \
    <<<"alter role :\"role\" password :'password';"
  with_role "$base" "$role" "$password" >"$VALUES/$role"
  put_secret "$name" "$VALUES/$role"
}

ensure_database() {
  local pooled admin
  pooled="$(SECRETS_PREFIX="$SERVER_SECRETS_PREFIX" secret_value DATABASE_URL)"
  admin="${pooled/-pooler./.}"
  if [ "$DRY_RUN" = 1 ]; then
    note "dry run: would apply infra/ledger/roles.sql, migrate ledger.* as ledger_migrator and grant ledger_runtime"
    return
  fi
  psql "$admin" -Xq -f "$LEDGER/roles.sql"
  ensure_database_role "$admin" ledger_migrator "$MIGRATOR_PARAMETER" "$admin"
  ensure_database_role "$admin" ledger_runtime "/${SECRETS_PREFIX}/DATABASE_URL" "$pooled"
  migrate_ledger
  psql "$admin" -Xq -f "$ROOT/apps/ledger-api/sql/ledger-runtime.sql"
}

ensure_grant() {
  local key="$1" grantee="$2"
  if [ "$(aws_ kms list-grants --key-id "$key" --query "Grants[?Name=='$APP'] | length(@)" --output text)" != 0 ]; then
    note "kms grant $APP"
    return
  fi
  for _ in 1 2 3 4 5 6; do
    if change kms create-grant --key-id "$key" --name "$APP" --grantee-principal "$grantee" \
      --operations GenerateDataKey Decrypt >/dev/null; then
      return
    fi
    sleep 10
  done
  fail "could not create the kms grant for $grantee"
}

data_keys_policy() {
  jq -cn --arg scope "$SCOPE_PATTERN" --arg key "$1" '{
    Version: "2012-10-17",
    Statement: [{Sid: "LedgerScopesOnly", Effect: "Deny", Resource: $key,
      Action: ["kms:GenerateDataKey", "kms:Decrypt"],
      Condition: {StringNotLike: {"kms:EncryptionContext:scope": $scope}}}]
  }'
}

ci_policy() {
  local account="$1"
  jq -cn --arg region "$REGION" --arg account "$account" --arg app "$APP" \
    --arg prefix "$SECRETS_PREFIX" --arg migrator "$MIGRATOR_PARAMETER" \
    --arg instance "arn:aws:iam::${account}:role/${INSTANCE_ROLE}" \
    --arg access "arn:aws:iam::${account}:role/${ACCESS_ROLE}" '
    ("arn:aws:ssm:" + $region + ":" + $account + ":parameter") as $parameters
    | {
      Version: "2012-10-17",
      Statement: [
        {Effect: "Allow", Action: ["ecr:GetAuthorizationToken", "apprunner:ListServices", "logs:DescribeLogGroups"],
          Resource: "*"},
        {Effect: "Allow", Resource: ("arn:aws:ecr:" + $region + ":" + $account + ":repository/" + $app), Action: [
          "ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart",
          "ecr:CompleteLayerUpload", "ecr:PutImage", "ecr:BatchGetImage", "ecr:DescribeImages",
          "ecr:GetLifecyclePolicy", "ecr:PutLifecyclePolicy", "ecr:BatchDeleteImage"]},
        {Effect: "Allow", Resource: ("arn:aws:apprunner:" + $region + ":" + $account + ":service/" + $app + "/*"),
          Action: ["apprunner:DescribeService", "apprunner:UpdateService", "apprunner:ListOperations"]},
        {Effect: "Allow", Action: "iam:PassRole", Resource: [$instance, $access]},
        {Effect: "Allow", Action: "ssm:GetParametersByPath", Resource: ($parameters + "/" + $prefix)},
        {Effect: "Allow", Action: "ssm:GetParameter", Resource: ($parameters + $migrator)},
        {Effect: "Allow", Action: "kms:Decrypt", Resource: "*",
          Condition: {StringEquals: {"kms:ViaService": ("ssm." + $region + ".amazonaws.com")}}},
        {Effect: "Allow", Action: "logs:PutRetentionPolicy",
          Resource: ("arn:aws:logs:" + $region + ":" + $account + ":log-group:/aws/apprunner/" + $app + "/*")}
      ]
    }'
}

ensure_ci_policy() {
  local account="$1" document="$2" arn current version
  arn="arn:aws:iam::${account}:policy/deploy-${APP}"
  if ! version="$(aws_ iam get-policy --policy-arn "$arn" --query Policy.DefaultVersionId --output text 2>/dev/null)"; then
    change iam create-policy --policy-name "deploy-${APP}" --policy-document "$document" >/dev/null
  else
    current="$(aws_ iam get-policy-version --policy-arn "$arn" --version-id "$version" \
      --query PolicyVersion.Document --output json)"
    if [ "$(jq -cS . <<<"$current")" = "$(jq -cS . <<<"$document")" ]; then
      note "policy deploy-${APP}"
    else
      aws_ iam list-policy-versions --policy-arn "$arn" \
        --query 'Versions[?!IsDefaultVersion].VersionId' --output text | tr '\t' '\n' \
        | sed -n 's/^v\([0-9][0-9]*\)$/\1/p' | sort -rn | awk 'NR > 3 { print "v" $1 }' \
        | while read -r old; do change iam delete-policy-version --policy-arn "$arn" --version-id "$old"; done
      change iam create-policy-version --policy-arn "$arn" --policy-document "$document" --set-as-default >/dev/null
    fi
  fi
  change iam attach-user-policy --user-name "$CI_USER" --policy-arn "$arn"
}

ensure_service() {
  local account="$1" queue_url="$2" data_key="$3" arn registry tag image start
  arn="$(service_arn)"
  if [ -n "$arn" ] && [ "$arn" != None ]; then
    note "service $APP (new revisions come from infra/ledger/deploy.sh)"
    return
  fi
  registry="${account}.dkr.ecr.${REGION}.amazonaws.com"
  tag="$(revision)"
  image="${registry}/${APP}:${tag}"
  start="$(start_command "$tag")"
  [ -n "$start" ] || fail "no CMD in $DOCKERFILE at $tag"
  if [ "$DRY_RUN" = 1 ]; then
    note "dry run: would build $image"
  else
    build_and_push "$registry" "$image" "$tag"
  fi
  change apprunner create-service --service-name "$APP" \
    --source-configuration "$(jq -cn --arg image "$image" --arg start "$start" --arg port "$LEDGER_PORT" \
      --arg access "arn:aws:iam::${account}:role/${ACCESS_ROLE}" --arg region "$REGION" \
      --arg key "$data_key" --arg queue "$queue_url" --argjson secrets "$(server_secrets)" '{
      AutoDeploymentsEnabled: false,
      AuthenticationConfiguration: {AccessRoleArn: $access},
      ImageRepository: {ImageIdentifier: $image, ImageRepositoryType: "ECR", ImageConfiguration: {
        Port: $port, StartCommand: $start, RuntimeEnvironmentSecrets: $secrets,
        RuntimeEnvironmentVariables: {AWS_REGION: $region, DATA_KMS_KEY_ID: $key, LEDGER_QUEUE_URL: $queue}}}
    }')" \
    --instance-configuration "$(jq -cn --arg cpu "$LEDGER_CPU" --arg memory "$LEDGER_MEMORY" \
      --arg role "arn:aws:iam::${account}:role/${INSTANCE_ROLE}" '{Cpu: $cpu, Memory: $memory, InstanceRoleArn: $role}')" \
    --health-check-configuration "$HEALTH_CHECK" >/dev/null
}

main() {
  local account instance_arn data_key pair dlq_url queue_url queue_arn_value
  CHANGE_LOG="$(mktemp)"
  VALUES="$(mktemp -d)"
  trap 'rm -rf "$VALUES" "$CHANGE_LOG"' EXIT
  umask 077
  account="$(account_id)"
  instance_arn="arn:aws:iam::${account}:role/${INSTANCE_ROLE}"

  ensure_repository
  ensure_role "$INSTANCE_ROLE" tasks.apprunner.amazonaws.com
  ensure_role "$ACCESS_ROLE" build.apprunner.amazonaws.com
  ensure_managed_policy "$ACCESS_ROLE" arn:aws:iam::aws:policy/service-role/AWSAppRunnerServicePolicyForECRAccess

  pair="$(ensure_queue_pair "$LEDGER_QUEUE" "$LEDGER_DLQ" "$account" '{}' '{}')"
  read -r dlq_url queue_url queue_arn_value <<<"$pair"
  ensure_queue_sse "$dlq_url"
  ensure_queue_sse "$queue_url"

  ensure_inline_policy "$INSTANCE_ROLE" read-parameters "$(parameters_policy "$account")"
  ensure_inline_policy "$INSTANCE_ROLE" ledger-queue "$(jq -cn --arg queue "$queue_arn_value" '{
    Version: "2012-10-17",
    Statement: [{Effect: "Allow", Resource: $queue, Action: [
      "sqs:SendMessage", "sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:ChangeMessageVisibility"
    ]}]
  }')"
  data_key="$(kms_key_arn "$DATA_KEY_ALIAS")"
  if [ -z "$data_key" ] || [ "$data_key" = None ]; then
    fail "kms key $DATA_KEY_ALIAS not found; run infra/server.sh first"
  fi
  ensure_inline_policy "$INSTANCE_ROLE" data-keys "$(data_keys_policy "$data_key")"
  ensure_grant "$data_key" "$instance_arn"

  ensure_database
  ensure_secret BETTER_AUTH_SECRET server_auth_secret
  ensure_secret LEDGER_CURSOR_KEY random_secret
  ensure_ci_policy "$account" "$(ci_policy "$account")"
  ensure_service "$account" "$queue_url" "$data_key"

  echo "queue: $queue_url" >&2
  echo "dead letters: $dlq_url" >&2
  echo "service: https://$(aws_ apprunner list-services \
    --query "ServiceSummaryList[?ServiceName=='$APP'].ServiceUrl | [0]" --output text)" >&2
  echo "changes: $(wc -l <"$CHANGE_LOG" | tr -d ' ')" >&2
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
