#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-2}"
APP="${APP:-avazal-server}"
CLUSTER="${CLUSTER:-avazal}"
DOMAIN="${DOMAIN:-api.avazal.com}"
QUEUE="${QUEUE:-mail-sync.fifo}"
DLQ="${DLQ:-mail-sync-dlq.fifo}"
AI_QUEUE="${AI_QUEUE:-mail-ai}"
AI_DLQ="${AI_DLQ:-mail-ai-dlq}"
AI_BACKFILL_QUEUE="${AI_QUEUE}-backfill"
AI_BACKFILL_DLQ="${AI_BACKFILL_DLQ:-mail-ai-backfill-dlq}"
OUTBOX_QUEUE="${OUTBOX_QUEUE:-mail-outbox}"
OUTBOX_DLQ="${OUTBOX_DLQ:-mail-outbox-dlq}"
ATTACHMENTS_BUCKET="${ATTACHMENTS_BUCKET:-avazal-attachments}"
DATA_KEY_ALIAS="${DATA_KEY_ALIAS:-alias/avazal-data}"
KEY_ADMIN_ROLE="${KEY_ADMIN_ROLE:-avazal-key-admin}"
TASK_ROLE="${TASK_ROLE:-AppRunnerAvazalInstanceRole}"
TASK_ROLE_SERVICE="${TASK_ROLE_SERVICE:-tasks.apprunner.amazonaws.com}"
LEDGER_KEYS_ROLE="${LEDGER_KEYS_ROLE:-avazal-ledger-keys}"
LEDGER_SECRETS_PREFIX="${LEDGER_SECRETS_PREFIX:-avazal/ledger}"
LEDGER_MIGRATOR_PARAMETER="${LEDGER_MIGRATOR_PARAMETER:-/avazal/ledger-migrator/DATABASE_URL}"
CI_USER="${CI_USER:-avazal-ci}"
ECR_ACCESS_ROLE="${ECR_ACCESS_ROLE:-AppRunnerECRAccessRole}"
ROTATE_KMS="${ROTATE_KMS:-0}"
SECRETS_PREFIX="${SECRETS_PREFIX:-avazal/server/core}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
CONTAINER_PORT=3003
TASK_CPU=512
TASK_MEMORY=1024
LOG_GROUP="/ecs/${APP}"
SKIP_COMPUTE="${SKIP_COMPUTE:-1}"
DRY_RUN="${DRY_RUN:-0}"
CHANGE_LOG="${CHANGE_LOG:-/dev/null}"
SOURCE_TAG=avazal:source

aws_() {
  aws --region "$REGION" ${AWS_ENDPOINT_URL:+--endpoint-url "$AWS_ENDPOINT_URL"} "$@"
}

change() {
  echo "$1 $2" >>"$CHANGE_LOG"
  echo "change: $*" >&2
  if [ "$DRY_RUN" = 1 ]; then
    echo "dry-run-$2"
    return 0
  fi
  aws_ "$@"
}

planned() {
  [[ "$1" == dry-run-* ]]
}

note() {
  echo "ok: $*" >&2
}

account_id() {
  if [ -n "${AWS_ACCOUNT_ID:-}" ]; then
    echo "$AWS_ACCOUNT_ID"
    return
  fi
  aws_ sts get-caller-identity --query Account --output text
}

ensure_queue() {
  local name="$1" attributes="$2" url
  if url="$(aws_ sqs get-queue-url --queue-name "$name" --query QueueUrl --output text 2>/dev/null)"; then
    note "queue $name"
  else
    url="$(change sqs create-queue --queue-name "$name" --attributes "$attributes" --query QueueUrl --output text)"
  fi
  echo "$url"
}

kms_key_arn() {
  aws_ kms describe-key --key-id "$1" --query KeyMetadata.Arn --output text 2>/dev/null || true
}

key_policy() {
  local account="$1" usage_statement="$2"
  jq -cn --arg account "$account" --arg admin "arn:aws:iam::${account}:role/${KEY_ADMIN_ROLE}" \
    --argjson usage "$usage_statement" '{
    Version: "2012-10-17",
    Statement: [
      {Sid: "AccountAdministersKeyExceptDeletion", Effect: "Allow",
        Principal: {AWS: ("arn:aws:iam::" + $account + ":root")},
        Action: ["kms:Describe*", "kms:Get*", "kms:List*", "kms:Create*", "kms:Put*", "kms:Update*",
          "kms:Enable*", "kms:TagResource", "kms:UntagResource", "kms:ReplicateKey"],
        Resource: "*"},
      {Sid: "OnlyKeyAdminMayDisableOrDelete", Effect: "Allow",
        Principal: {AWS: $admin},
        Action: ["kms:DisableKey", "kms:ScheduleKeyDeletion", "kms:CancelKeyDeletion"],
        Resource: "*"}
    ] + $usage
  }'
}

ensure_kms_key() {
  local alias_name="$1" description="$2" policy="$3" arn key_id
  arn="$(kms_key_arn "$alias_name")"
  if [ -z "$arn" ] || [ "$arn" = "None" ]; then
    key_id="$(change kms create-key --description "$description" \
      --key-spec SYMMETRIC_DEFAULT --key-usage ENCRYPT_DECRYPT \
      --policy "$policy" --query KeyMetadata.KeyId --output text)"
    if planned "$key_id"; then
      arn="$key_id"
    else
      change kms create-alias --alias-name "$alias_name" --target-key-id "$key_id" >/dev/null
      arn="$(kms_key_arn "$key_id")"
    fi
  else
    note "kms key $alias_name"
    if [ "$(aws_ kms get-key-policy --key-id "$arn" --policy-name default --query Policy --output text | jq -cS .)" \
      != "$(echo "$policy" | jq -cS .)" ]; then
      change kms put-key-policy --key-id "$arn" --policy-name default --policy "$policy" >/dev/null
    fi
  fi
  if planned "$arn"; then
    echo "$arn"
    return
  fi
  if [ "$ROTATE_KMS" = 1 ] \
    && [ "$(aws_ kms get-key-rotation-status --key-id "$arn" --query KeyRotationEnabled --output text)" != "True" ]; then
    change kms enable-key-rotation --key-id "$arn" >/dev/null
  else
    note "kms rotation $alias_name (ROTATE_KMS=$ROTATE_KMS)"
  fi
  echo "$arn"
}

data_key_usage() {
  local task_role="$1" ledger_role="$2"
  jq -cn --arg role "$task_role" --arg ledger "$ledger_role" '
    def sealer($sid; $principal; $scopes): {
      Sid: $sid, Effect: "Allow", Principal: {AWS: $principal},
      Action: ["kms:GenerateDataKey", "kms:Decrypt"], Resource: "*",
      Condition: {
        "ForAllValues:StringEquals": {"kms:EncryptionContextKeys": "scope"},
        "StringLike": {"kms:EncryptionContext:scope": $scopes}
      }
    };
    [sealer("ServerSealsScopedDataKeys"; $role; ["chat:*", "mail:*", "org:*"]),
      sealer("LedgerSealsLedgerDataKeys"; $ledger; ["ledger:*"])]'
}

ensure_ledger_keys_role() {
  local task_role="$1" trust
  trust="$(jq -cn --arg role "$task_role" '{
    Version: "2012-10-17",
    Statement: [{Effect: "Allow", Principal: {AWS: $role}, Action: "sts:AssumeRole"}]
  }')"
  if aws_ iam get-role --role-name "$LEDGER_KEYS_ROLE" >/dev/null 2>&1; then
    note "role $LEDGER_KEYS_ROLE"
    return
  fi
  change iam create-role --role-name "$LEDGER_KEYS_ROLE" \
    --description "Ledger data keys: the server assumes it so ledger code can only open ledger:* scopes" \
    --assume-role-policy-document "$trust" >/dev/null
  [ "$DRY_RUN" = 1 ] || sleep 15
}

ci_policy() {
  local account="$1" data_key="$2"
  jq -cn --arg region "$REGION" --arg account "$account" --arg app "$APP" --arg key "$data_key" \
    --arg core "$SECRETS_PREFIX" --arg ledger "$LEDGER_SECRETS_PREFIX" --arg migrator "$LEDGER_MIGRATOR_PARAMETER" \
    --arg access "arn:aws:iam::${account}:role/${ECR_ACCESS_ROLE}" --arg instance "arn:aws:iam::${account}:role/${TASK_ROLE}" '
    ("arn:aws:ssm:" + $region + ":" + $account + ":parameter") as $parameters
    | ("arn:aws:apprunner:" + $region + ":" + $account + ":service/" + $app + "/*") as $service
    | {
      Version: "2012-10-17",
      Statement: [
        {Effect: "Allow", Resource: "*", Action: ["ecr:GetAuthorizationToken", "apprunner:ListServices",
          "apprunner:ListOperations", "apprunner:DescribeAutoScalingConfiguration", "logs:DescribeLogGroups"]},
        {Effect: "Allow", Resource: ("arn:aws:ecr:" + $region + ":" + $account + ":repository/" + $app), Action: [
          "ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart",
          "ecr:CompleteLayerUpload", "ecr:PutImage", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer",
          "ecr:DescribeImages", "ecr:GetLifecyclePolicy", "ecr:PutLifecyclePolicy", "ecr:BatchDeleteImage"]},
        {Effect: "Allow", Resource: $service, Action: ["apprunner:DescribeService", "apprunner:UpdateService",
          "apprunner:StartDeployment"]},
        {Effect: "Allow", Action: "iam:PassRole", Resource: [$access, $instance]},
        {Effect: "Allow", Action: "kms:DescribeKey", Resource: $key},
        {Effect: "Allow", Action: "secretsmanager:GetSecretValue",
          Resource: ("arn:aws:secretsmanager:" + $region + ":" + $account + ":secret:" + $core + "/DATABASE_URL-*")},
        {Effect: "Allow", Action: "ssm:GetParametersByPath",
          Resource: [($parameters + "/" + $core), ($parameters + "/" + $core + "/"),
            ($parameters + "/" + $ledger), ($parameters + "/" + $ledger + "/")]},
        {Effect: "Allow", Action: ["ssm:GetParameter", "ssm:PutParameter", "ssm:DeleteParameter",
          "ssm:AddTagsToResource", "ssm:ListTagsForResource"],
          Resource: [($parameters + "/" + $core + "/*"), ($parameters + "/" + $ledger + "/*")]},
        {Effect: "Allow", Action: "ssm:GetParameter", Resource: ($parameters + $migrator)},
        {Effect: "Allow", Action: ["kms:Decrypt", "kms:Encrypt"], Resource: "*",
          Condition: {StringEquals: {"kms:ViaService": ("ssm." + $region + ".amazonaws.com")}}},
        {Effect: "Allow", Action: ["logs:PutRetentionPolicy", "logs:GetLogEvents", "logs:FilterLogEvents"],
          Resource: ("arn:aws:logs:" + $region + ":" + $account + ":log-group:/aws/apprunner/" + $app + "/*")}
      ]
    }'
}

ensure_queue_sse() {
  local url="$1" enabled
  planned "$url" && return
  enabled="$(aws_ sqs get-queue-attributes --queue-url "$url" --attribute-names SqsManagedSseEnabled \
    --query Attributes.SqsManagedSseEnabled --output text 2>/dev/null || echo None)"
  if [ "$enabled" = "true" ]; then
    note "queue sse $url"
    return
  fi
  change sqs set-queue-attributes --queue-url "$url" --attributes SqsManagedSseEnabled=true >/dev/null
}

queue_arn() {
  aws_ sqs get-queue-attributes --queue-url "$1" --attribute-names QueueArn --query Attributes.QueueArn --output text
}

known_queue_arn() {
  local url="$1" name="$2" account="$3"
  queue_arn "$url" 2>/dev/null || echo "arn:aws:sqs:${REGION}:${account}:${name}"
}

ensure_queue_pair() {
  local name="$1" dlq="$2" account="$3" dlq_extra="$4" queue_extra="$5" dlq_url dlq_arn url
  dlq_url="$(ensure_queue "$dlq" "$(jq -cn --argjson extra "$dlq_extra" '$extra + {MessageRetentionPeriod: "1209600"}')")"
  dlq_arn="$(known_queue_arn "$dlq_url" "$dlq" "$account")"
  url="$(ensure_queue "$name" "$(jq -cn --arg dlq "$dlq_arn" --argjson extra "$queue_extra" '$extra + {
    VisibilityTimeout: "60",
    RedrivePolicy: ({deadLetterTargetArn: $dlq, maxReceiveCount: 5} | tojson)
  }')")"
  echo "$dlq_url $url $(known_queue_arn "$url" "$name" "$account")"
}

ensure_bucket_setting() {
  local bucket="$1" label="$2" current="$3" desired="$4"
  shift 4
  if [ "$(echo "$current" | jq -cS .)" = "$(echo "$desired" | jq -cS .)" ]; then
    note "bucket $bucket $label"
    return
  fi
  change s3api "$@" --bucket "$bucket"
}

ensure_bucket() {
  local bucket="$1" access encryption
  if aws_ s3api head-bucket --bucket "$bucket" >/dev/null 2>&1; then
    note "bucket $bucket"
  else
    change s3api create-bucket --bucket "$bucket" \
      --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null
  fi

  access='{"BlockPublicAcls":true,"IgnorePublicAcls":true,"BlockPublicPolicy":true,"RestrictPublicBuckets":true}'
  ensure_bucket_setting "$bucket" "public access block" \
    "$(aws_ s3api get-public-access-block --bucket "$bucket" \
      --query PublicAccessBlockConfiguration --output json 2>/dev/null || echo '{}')" \
    "$access" put-public-access-block --public-access-block-configuration "$access"

  encryption='{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
  ensure_bucket_setting "$bucket" "default encryption" \
    "$(aws_ s3api get-bucket-encryption --bucket "$bucket" --output json 2>/dev/null \
      | jq -c '{Rules: [.ServerSideEncryptionConfiguration.Rules[] | {ApplyServerSideEncryptionByDefault: {SSEAlgorithm: .ApplyServerSideEncryptionByDefault.SSEAlgorithm}}]}' 2>/dev/null \
      || echo '{}')" \
    "$encryption" put-bucket-encryption --server-side-encryption-configuration "$encryption"

  if aws_ s3api get-bucket-cors --bucket "$bucket" >/dev/null 2>&1; then
    change s3api delete-bucket-cors --bucket "$bucket"
  else
    note "bucket $bucket no cors"
  fi
}

ensure_role() {
  local name="$1" service="$2"
  if aws_ iam get-role --role-name "$name" >/dev/null 2>&1; then
    note "role $name"
    return
  fi
  change iam create-role --role-name "$name" --assume-role-policy-document "{
    \"Version\": \"2012-10-17\",
    \"Statement\": [{\"Effect\": \"Allow\", \"Principal\": {\"Service\": \"$service\"}, \"Action\": \"sts:AssumeRole\"}]
  }" >/dev/null
}

ensure_key_admin_role() {
  local account="$1"
  if aws_ iam get-role --role-name "$KEY_ADMIN_ROLE" >/dev/null 2>&1; then
    note "role $KEY_ADMIN_ROLE"
    return
  fi
  change iam create-role --role-name "$KEY_ADMIN_ROLE" \
    --description "Break-glass: the only principal that may disable or delete the data key" \
    --assume-role-policy-document "$(jq -cn --arg root "arn:aws:iam::${account}:root" '{
      Version: "2012-10-17",
      Statement: [{Effect: "Allow", Principal: {AWS: $root}, Action: "sts:AssumeRole",
        Condition: {Bool: {"aws:MultiFactorAuthPresent": "true"}}}]
    }')" >/dev/null
  [ "$DRY_RUN" = 1 ] || sleep 15
}

ensure_inline_policy() {
  local role="$1" name="$2" document="$3" current
  current="$(aws_ iam get-role-policy --role-name "$role" --policy-name "$name" --query PolicyDocument --output json 2>/dev/null || echo "{}")"
  if [ "$(echo "$current" | jq -cS .)" = "$(echo "$document" | jq -cS .)" ]; then
    note "policy $role/$name"
    return
  fi
  change iam put-role-policy --role-name "$role" --policy-name "$name" --policy-document "$document"
}

parameter_source() {
  aws_ ssm list-tags-for-resource --resource-type Parameter --resource-id "$1" \
    --query "TagList[?Key=='$SOURCE_TAG'].Value | [0]" --output text 2>/dev/null || echo None
}

ensure_secret_parameter() {
  local name="$1" value="$2" source="$3"
  if aws_ ssm get-parameter --name "$name" --with-decryption --query Parameter.Value --output json 2>/dev/null \
    | jq -j . >"$value.current" && [ -s "$value" ] && cmp -s "$value" "$value.current"; then
    note "parameter $name unchanged"
  else
    change ssm put-parameter --name "$name" --type SecureString --tier Standard --overwrite \
      --value "file://$value" >/dev/null
  fi
  rm -f "$value.current"
  if [ "$(parameter_source "$name")" != "$source" ]; then
    change ssm add-tags-to-resource --resource-type Parameter --resource-id "$name" \
      --tags "Key=$SOURCE_TAG,Value=$source" >/dev/null
  fi
}

parameters_policy() {
  jq -cn --arg parameters "arn:aws:ssm:${REGION}:$1:parameter/" --arg core "$SECRETS_PREFIX" \
    --arg ledger "$LEDGER_SECRETS_PREFIX" --arg ssm "ssm.${REGION}.amazonaws.com" '{
    Version: "2012-10-17",
    Statement: [
      {Effect: "Allow", Action: "ssm:GetParameters",
        Resource: [($parameters + $core + "/*"), ($parameters + $ledger + "/*")]},
      {Effect: "Allow", Action: "kms:Decrypt", Resource: "*", Condition: {StringEquals: {"kms:ViaService": $ssm}}}
    ]
  }'
}

ensure_managed_policy() {
  local role="$1" arn="$2"
  if aws_ iam list-attached-role-policies --role-name "$role" --query "AttachedPolicies[?PolicyArn=='$arn'] | length(@)" --output text 2>/dev/null | grep -qx 1; then
    note "managed policy $arn on $role"
    return
  fi
  change iam attach-role-policy --role-name "$role" --policy-arn "$arn"
}

ensure_customer_policy() {
  local name="$1" document="$2" arn current version
  arn="arn:aws:iam::$(account_id):policy/${name}"
  if ! version="$(aws_ iam get-policy --policy-arn "$arn" --query Policy.DefaultVersionId --output text 2>/dev/null)"; then
    change iam create-policy --policy-name "$name" --policy-document "$document" >/dev/null
  else
    current="$(aws_ iam get-policy-version --policy-arn "$arn" --version-id "$version" \
      --query PolicyVersion.Document --output json)"
    if [ "$(jq -cS . <<<"$current")" = "$(jq -cS . <<<"$document")" ]; then
      note "policy $name"
    else
      aws_ iam list-policy-versions --policy-arn "$arn" \
        --query 'Versions[?!IsDefaultVersion].VersionId' --output text | tr '\t' '\n' \
        | sed -n 's/^v\([0-9][0-9]*\)$/\1/p' | sort -rn | awk 'NR > 3 { print "v" $1 }' \
        | while read -r old; do change iam delete-policy-version --policy-arn "$arn" --version-id "$old"; done
      change iam create-policy-version --policy-arn "$arn" --policy-document "$document" --set-as-default >/dev/null
    fi
  fi
}

ensure_user_policy() {
  local user="$1" arn="$2"
  if aws_ iam list-attached-user-policies --user-name "$user" --query "AttachedPolicies[?PolicyArn=='$arn'] | length(@)" --output text 2>/dev/null | grep -qx 1; then
    note "managed policy $arn on $user"
    return
  fi
  change iam attach-user-policy --user-name "$user" --policy-arn "$arn"
}

ensure_schedule() {
  local name="$1" expression="$2" job="$3" target_arn="$4" role_arn="$5" group="${6:-schedule:$3}"
  local target current
  target="$(jq -cn \
    --arg arn "$target_arn" --arg role "$role_arn" --arg job "$job" --arg group "$group" \
    '{Arn: $arn, RoleArn: $role, Input: ("{\"_tag\":\"" + $job + "\",\"at\":\"<aws.scheduler.scheduled-time>\"}"), SqsParameters: {MessageGroupId: $group}}')"
  if current="$(aws_ scheduler get-schedule --name "$name" \
    --query '[ScheduleExpression, Target.SqsParameters.MessageGroupId]' --output text 2>/dev/null)"; then
    if [ "$current" = "$expression"$'\t'"$group" ]; then
      note "schedule $name"
      return
    fi
    change scheduler update-schedule --name "$name" \
      --schedule-expression "$expression" \
      --flexible-time-window Mode=OFF \
      --state ENABLED \
      --target "$target" >/dev/null
    return
  fi
  change scheduler create-schedule --name "$name" \
    --schedule-expression "$expression" \
    --flexible-time-window Mode=OFF \
    --target "$target" >/dev/null
}

retire_schedule() {
  local name="$1"
  if ! aws_ scheduler get-schedule --name "$name" >/dev/null 2>&1; then
    note "schedule $name retired"
    return
  fi
  change scheduler delete-schedule --name "$name"
}

ensure_log_group() {
  if aws_ logs describe-log-groups --log-group-name-prefix "$LOG_GROUP" --query "logGroups[?logGroupName=='$LOG_GROUP'] | length(@)" --output text | grep -qx 1; then
    note "log group $LOG_GROUP"
    return
  fi
  change logs create-log-group --log-group-name "$LOG_GROUP"
  change logs put-retention-policy --log-group-name "$LOG_GROUP" --retention-in-days 30
}

ensure_security_group() {
  local name="$1" description="$2" vpc="$3" id
  id="$(aws_ ec2 describe-security-groups --filters "Name=group-name,Values=$name" "Name=vpc-id,Values=$vpc" --query 'SecurityGroups[0].GroupId' --output text)"
  if [ "$id" != "None" ]; then
    note "security group $name"
    echo "$id"
    return
  fi
  change ec2 create-security-group --group-name "$name" --description "$description" --vpc-id "$vpc" --query GroupId --output text
}

ensure_ingress() {
  local group="$1" port="$2" source="$3" existing=0
  planned "$group" || existing="$(aws_ ec2 describe-security-group-rules --filters "Name=group-id,Values=$group" \
    --query "SecurityGroupRules[?IsEgress==\`false\` && FromPort==\`$port\` && (CidrIpv4=='$source' || ReferencedGroupInfo.GroupId=='$source')] | length(@)" --output text)"
  if [ "$existing" != "0" ]; then
    note "ingress $group:$port from $source"
    return
  fi
  if [[ "$source" == */* ]]; then
    change ec2 authorize-security-group-ingress --group-id "$group" --protocol tcp --port "$port" --cidr "$source" >/dev/null
  else
    change ec2 authorize-security-group-ingress --group-id "$group" --protocol tcp --port "$port" --source-group "$source" >/dev/null
  fi
}

ensure_certificate() {
  local arn
  arn="$(aws_ acm list-certificates --query "CertificateSummaryList[?DomainName=='$DOMAIN'].CertificateArn | [0]" --output text)"
  if [ "$arn" != "None" ]; then
    note "certificate $DOMAIN"
    echo "$arn"
    return
  fi
  change acm request-certificate --domain-name "$DOMAIN" --validation-method DNS --query CertificateArn --output text
}

ensure_compute() {
  local account="$1" queue_url="$2" ai_queue_url="$3" outbox_queue_url="$4" execution_role="$5" task_role="$6" bucket="$7" data_key="$8"
  local vpc subnets alb_sg task_sg cert_arn alb_arn tg_arn
  ensure_role "${APP}-execution" ecs-tasks.amazonaws.com
  ensure_managed_policy "${APP}-execution" arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy
  ensure_inline_policy "${APP}-execution" read-parameters "$(parameters_policy "$account")"
  ensure_log_group
  vpc="$(aws_ ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)"
  subnets="$(aws_ ec2 describe-subnets --filters "Name=vpc-id,Values=$vpc" Name=default-for-az,Values=true --query 'Subnets[].SubnetId' --output text | tr '\t' ',')"

  local subnet_list
  read -r -a subnet_list <<<"${subnets//,/ }"

  alb_sg="$(ensure_security_group "${APP}-alb" "Public HTTPS to ${APP}" "$vpc")"
  task_sg="$(ensure_security_group "${APP}-task" "ALB to ${APP} tasks" "$vpc")"
  ensure_ingress "$alb_sg" 443 0.0.0.0/0
  ensure_ingress "$alb_sg" 80 0.0.0.0/0
  ensure_ingress "$task_sg" "$CONTAINER_PORT" "$alb_sg"

  cert_arn="$(ensure_certificate)"
  aws_ acm describe-certificate --certificate-arn "$cert_arn" \
    --query 'Certificate.DomainValidationOptions[].ResourceRecord' --output table >&2 || true

  alb_arn="$(aws_ elbv2 describe-load-balancers --names "$APP" --query 'LoadBalancers[0].LoadBalancerArn' --output text 2>/dev/null || true)"
  if [ -z "$alb_arn" ] || [ "$alb_arn" = "None" ]; then
    alb_arn="$(change elbv2 create-load-balancer --name "$APP" --type application --scheme internet-facing \
      --security-groups "$alb_sg" --subnets "${subnet_list[@]}" --query 'LoadBalancers[0].LoadBalancerArn' --output text)"
  else
    note "load balancer $APP"
  fi

  tg_arn="$(aws_ elbv2 describe-target-groups --names "$APP" --query 'TargetGroups[0].TargetGroupArn' --output text 2>/dev/null || true)"
  if [ -z "$tg_arn" ] || [ "$tg_arn" = "None" ]; then
    tg_arn="$(change elbv2 create-target-group --name "$APP" --protocol HTTP --port "$CONTAINER_PORT" \
      --vpc-id "$vpc" --target-type ip --health-check-path /healthz --matcher HttpCode=200 \
      --query 'TargetGroups[0].TargetGroupArn' --output text)"
  else
    note "target group $APP"
  fi

  if aws_ elbv2 describe-listeners --load-balancer-arn "$alb_arn" --query 'Listeners[?Port==`443`] | length(@)' --output text 2>/dev/null | grep -qx 1; then
    note "listener 443"
  else
    change elbv2 create-listener --load-balancer-arn "$alb_arn" --protocol HTTPS --port 443 \
      --certificates "CertificateArn=$cert_arn" --ssl-policy ELBSecurityPolicy-TLS13-1-2-2021-06 \
      --default-actions "Type=forward,TargetGroupArn=$tg_arn" >/dev/null
  fi
  if aws_ elbv2 describe-listeners --load-balancer-arn "$alb_arn" --query 'Listeners[?Port==`80`] | length(@)' --output text 2>/dev/null | grep -qx 1; then
    note "listener 80"
  else
    change elbv2 create-listener --load-balancer-arn "$alb_arn" --protocol HTTP --port 80 \
      --default-actions 'Type=redirect,RedirectConfig={Protocol=HTTPS,Port=443,StatusCode=HTTP_301}' >/dev/null
  fi

  if aws_ ecs describe-clusters --clusters "$CLUSTER" --query 'clusters[?status==`ACTIVE`] | length(@)' --output text | grep -qx 1; then
    note "cluster $CLUSTER"
  else
    change ecs create-cluster --cluster-name "$CLUSTER" >/dev/null
  fi

  local secrets image task_definition
  secrets="$(aws_ ssm get-parameters-by-path --path "/${SECRETS_PREFIX}/" \
    --query 'Parameters[].{name: Name, arn: ARN}' --output json \
    | jq -c --arg prefix "/${SECRETS_PREFIX}/" '[.[] | {name: (.name | ltrimstr($prefix)), valueFrom: .arn}]')"
  image="${account}.dkr.ecr.${REGION}.amazonaws.com/${APP}:${IMAGE_TAG}"
  task_definition="$(jq -n \
    --arg family "$APP" --arg image "$image" --arg queue "$queue_url" --arg ai_queue "$ai_queue_url" \
    --arg outbox_queue "$outbox_queue_url" --arg region "$REGION" --arg bucket "$bucket" --arg data_key "$data_key" \
    --arg logs "$LOG_GROUP" --arg execution "$execution_role" --arg task "$task_role" \
    --arg cpu "$TASK_CPU" --arg memory "$TASK_MEMORY" --argjson port "$CONTAINER_PORT" \
    --argjson secrets "$secrets" '{
      family: $family, networkMode: "awsvpc", requiresCompatibilities: ["FARGATE"],
      cpu: $cpu, memory: $memory, executionRoleArn: $execution, taskRoleArn: $task,
      runtimePlatform: {cpuArchitecture: "ARM64", operatingSystemFamily: "LINUX"},
      containerDefinitions: [{
        name: $family, image: $image, essential: true,
        portMappings: [{containerPort: $port, protocol: "tcp"}],
        environment: [
          {name: "WORKER_ENABLED", value: "true"},
          {name: "MAIL_QUEUE_URL", value: $queue},
          {name: "AI_QUEUE_URL", value: $ai_queue},
          {name: "OUTBOX_QUEUE_URL", value: $outbox_queue},
          {name: "ATTACHMENTS_BUCKET", value: $bucket},
          {name: "DATA_KMS_KEY_ID", value: $data_key},
          {name: "AWS_REGION", value: $region}
        ],
        secrets: $secrets,
        logConfiguration: {logDriver: "awslogs", options: {
          "awslogs-group": $logs, "awslogs-region": $region, "awslogs-stream-prefix": "server"}}
      }]
    }')"

  if aws_ ecs describe-task-definition --task-definition "$APP" >/dev/null 2>&1; then
    note "task definition $APP (new revisions come from the deploy workflow)"
  else
    change ecs register-task-definition --cli-input-json "$task_definition" >/dev/null
  fi

  if aws_ ecs describe-services --cluster "$CLUSTER" --services "$APP" --query 'services[?status==`ACTIVE`] | length(@)' --output text | grep -qx 1; then
    note "service $APP"
  else
    change ecs create-service --cluster "$CLUSTER" --service-name "$APP" --task-definition "$APP" \
      --desired-count 1 --launch-type FARGATE \
      --network-configuration "awsvpcConfiguration={subnets=[${subnets}],securityGroups=[${task_sg}],assignPublicIp=ENABLED}" \
      --load-balancers "targetGroupArn=${tg_arn},containerName=${APP},containerPort=${CONTAINER_PORT}" \
      --health-check-grace-period-seconds 60 \
      --deployment-configuration 'maximumPercent=200,minimumHealthyPercent=100,deploymentCircuitBreaker={enable=true,rollback=true}' >/dev/null
  fi

  echo "load balancer DNS: $(aws_ elbv2 describe-load-balancers --load-balancer-arns "$alb_arn" --query 'LoadBalancers[0].DNSName' --output text 2>/dev/null || echo pending)" >&2
}

main() {
  local account dlq_url queue_url queue_arn_value scheduler_role_arn pair
  local ai_dlq_url ai_queue_url ai_queue_arn
  local ai_backfill_dlq_url ai_backfill_queue_url ai_backfill_queue_arn
  local outbox_dlq_url outbox_queue_url outbox_queue_arn
  local task_role_arn data_key_arn queue
  if [ "$SKIP_COMPUTE" != 1 ] && [ "$TASK_ROLE_SERVICE" != ecs-tasks.amazonaws.com ]; then
    echo "SKIP_COMPUTE=0 builds the Fargate stack; set TASK_ROLE=${APP}-task TASK_ROLE_SERVICE=ecs-tasks.amazonaws.com too" >&2
    exit 1
  fi
  CHANGE_LOG="$(mktemp)"
  trap 'rm -f "$CHANGE_LOG"' EXIT
  account="$(account_id)"
  task_role_arn="arn:aws:iam::${account}:role/${TASK_ROLE}"

  ensure_role "$TASK_ROLE" "$TASK_ROLE_SERVICE"
  ensure_ledger_keys_role "$task_role_arn"
  ensure_key_admin_role "$account"
  data_key_arn="$(ensure_kms_key "$DATA_KEY_ALIAS" "Avazal data master key: wraps per-scope data keys" \
    "$(key_policy "$account" "$(data_key_usage "$task_role_arn" "arn:aws:iam::${account}:role/${LEDGER_KEYS_ROLE}")")")"
  ensure_inline_policy "$TASK_ROLE" ledger-keys "$(jq -cn --arg role "arn:aws:iam::${account}:role/${LEDGER_KEYS_ROLE}" '{
    Version: "2012-10-17",
    Statement: [{Effect: "Allow", Action: "sts:AssumeRole", Resource: $role}]
  }')"
  ensure_customer_policy "deploy-${APP}" "$(ci_policy "$account" "$data_key_arn")"
  ensure_user_policy "$CI_USER" "arn:aws:iam::${account}:policy/deploy-${APP}"

  pair="$(ensure_queue_pair "$QUEUE" "$DLQ" "$account" '{"FifoQueue":"true"}' \
    '{"FifoQueue":"true","ContentBasedDeduplication":"true"}')"
  read -r dlq_url queue_url queue_arn_value <<<"$pair"
  pair="$(ensure_queue_pair "$AI_QUEUE" "$AI_DLQ" "$account" '{}' '{}')"
  read -r ai_dlq_url ai_queue_url ai_queue_arn <<<"$pair"
  pair="$(ensure_queue_pair "$AI_BACKFILL_QUEUE" "$AI_BACKFILL_DLQ" "$account" '{}' '{}')"
  read -r ai_backfill_dlq_url ai_backfill_queue_url ai_backfill_queue_arn <<<"$pair"
  pair="$(ensure_queue_pair "$OUTBOX_QUEUE" "$OUTBOX_DLQ" "$account" '{}' '{}')"
  read -r outbox_dlq_url outbox_queue_url outbox_queue_arn <<<"$pair"

  for queue in "$dlq_url" "$queue_url" "$ai_dlq_url" "$ai_queue_url" "$ai_backfill_dlq_url" \
    "$ai_backfill_queue_url" "$outbox_dlq_url" "$outbox_queue_url"; do
    ensure_queue_sse "$queue"
  done

  ensure_inline_policy "$TASK_ROLE" data-keys "$(jq -cn --arg data "$data_key_arn" '{
    Version: "2012-10-17",
    Statement: [
      {Effect: "Allow", Resource: $data, Action: ["kms:GenerateDataKey", "kms:Decrypt"],
        Condition: {"ForAllValues:StringEquals": {"kms:EncryptionContextKeys": ["scope"]}}}
    ]
  }')"
  ensure_inline_policy "$TASK_ROLE" mail-queue "$(jq -cn --arg queue "$queue_arn_value" --arg ai_queue "$ai_queue_arn" \
    --arg ai_backfill_queue "$ai_backfill_queue_arn" --arg outbox_queue "$outbox_queue_arn" '{
    Version: "2012-10-17",
    Statement: [{Effect: "Allow", Resource: [$queue, $ai_queue, $ai_backfill_queue, $outbox_queue], Action: [
      "sqs:SendMessage", "sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:ChangeMessageVisibility"
    ]}]
  }')"

  if [ "$TASK_ROLE_SERVICE" = tasks.apprunner.amazonaws.com ]; then
    ensure_inline_policy "$TASK_ROLE" read-parameters "$(parameters_policy "$account")"
  fi

  ensure_bucket "$ATTACHMENTS_BUCKET"
  ensure_inline_policy "$TASK_ROLE" attachments "$(jq -cn --arg objects "arn:aws:s3:::${ATTACHMENTS_BUCKET}/org/*" \
    --arg bucket "arn:aws:s3:::${ATTACHMENTS_BUCKET}" '{
    Version: "2012-10-17",
    Statement: [
      {Effect: "Allow", Resource: $objects, Action: [
        "s3:PutObject", "s3:GetObject", "s3:DeleteObject"
      ]},
      {Effect: "Allow", Resource: $bucket, Action: ["s3:ListBucket"],
        Condition: {StringLike: {"s3:prefix": ["org/*"]}}}
    ]
  }')"

  ensure_role "${APP}-scheduler" scheduler.amazonaws.com
  ensure_inline_policy "${APP}-scheduler" send-schedules "$(jq -cn --arg queue "$queue_arn_value" '{
    Version: "2012-10-17",
    Statement: [{Effect: "Allow", Action: "sqs:SendMessage", Resource: $queue}]
  }')"
  scheduler_role_arn="arn:aws:iam::${account}:role/${APP}-scheduler"
  ensure_schedule "${APP}-renew-watches" "rate(1 day)" RenewWatches "$queue_arn_value" "$scheduler_role_arn"
  ensure_schedule "${APP}-sweep-stale" "rate(5 minutes)" SweepStale "$queue_arn_value" "$scheduler_role_arn"
  retire_schedule "${APP}-check-sending-domains"
  retire_schedule "${APP}-pull-postmaster"
  ensure_schedule "${APP}-extend-calendar-window" "rate(1 day)" ExtendCalendarWindow "$queue_arn_value" "$scheduler_role_arn"
  retire_schedule "${APP}-release-expired-holds"
  ensure_schedule "${APP}-sweep-keys" "rate(1 day)" SweepKeys "$queue_arn_value" "$scheduler_role_arn"
  ensure_schedule "${APP}-prune-access-events" "rate(1 day)" PruneAccessEvents "$queue_arn_value" "$scheduler_role_arn" access:schedules
  ensure_schedule "${APP}-chat-sweep" "rate(5 minutes)" ChatSweep "$queue_arn_value" "$scheduler_role_arn"
  ensure_schedule "${APP}-trigger-tick" "rate(1 minute)" TriggerTick "$queue_arn_value" "$scheduler_role_arn" trigger-tick

  if [ "$SKIP_COMPUTE" = 1 ]; then
    note "compute skipped"
  else
    ensure_compute "$account" "$queue_url" "$ai_queue_url" "$outbox_queue_url" \
      "arn:aws:iam::${account}:role/${APP}-execution" "$task_role_arn" \
      "$ATTACHMENTS_BUCKET" "$data_key_arn"
  fi

  echo "queue: $queue_url" >&2
  echo "ai queue: $ai_queue_url" >&2
  echo "ai backfill queue: $ai_backfill_queue_url" >&2
  echo "outbox queue: $outbox_queue_url" >&2
  echo "attachments bucket: $ATTACHMENTS_BUCKET" >&2
  echo "data key (DATA_KMS_KEY_ID): $data_key_arn" >&2
  echo "changes: $(wc -l <"$CHANGE_LOG" | tr -d ' ')" >&2
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
