#!/usr/bin/env bash

ALERT_TOPIC="${ALERT_TOPIC:-avazal-alerts}"
ALERT_EMAIL="${ALERT_EMAIL:-}"
TRAIL_NAME="${TRAIL_NAME:-${APP}-kms-audit}"
TRAIL_LOG_GROUP="${TRAIL_LOG_GROUP:-/aws/cloudtrail/${TRAIL_NAME}}"
TRAIL_ROLE="${TRAIL_ROLE:-${APP}-cloudtrail}"
METRIC_NAMESPACE="${METRIC_NAMESPACE:-Avazal/${APP}}"
SERVER_FRONTEND="${SERVER_FRONTEND:-$([ "$TASK_ROLE_SERVICE" = tasks.apprunner.amazonaws.com ] && echo apprunner || echo alb)}"

ensure_alert_topic() {
  local topic="$1" subscriptions
  change sns create-topic --name "$ALERT_TOPIC" >/dev/null
  if [ -n "$ALERT_EMAIL" ]; then
    if [ "$DRY_RUN" = 1 ]; then
      note "confirm email subscription for $ALERT_EMAIL when applying"
      return
    fi
    subscriptions="$(aws_ sns list-subscriptions-by-topic --topic-arn "$topic" --output json)"
    if ! jq -e --arg email "$ALERT_EMAIL" '.Subscriptions[] | select(.Protocol == "email" and .Endpoint == $email)' <<<"$subscriptions" >/dev/null; then
      change sns subscribe --topic-arn "$topic" --protocol email --notification-endpoint "$ALERT_EMAIL" >/dev/null
    fi
  fi
}

ensure_alarm() {
  local name="$1" topic="$2"
  shift 2
  change cloudwatch put-metric-alarm --alarm-name "${APP}-${name}" \
    --alarm-actions "$topic" --ok-actions "$topic" --treat-missing-data notBreaching "$@" >/dev/null
}

ensure_audit_trail() {
  local account="$1" bucket="${TRAIL_BUCKET:-${APP}-audit-${1}-${REGION}}" trail_arn log_arn policy
  trail_arn="arn:aws:cloudtrail:${REGION}:${account}:trail/${TRAIL_NAME}"
  log_arn="arn:aws:logs:${REGION}:${account}:log-group:${TRAIL_LOG_GROUP}"
  if ! aws_ s3api head-bucket --bucket "$bucket" >/dev/null 2>&1; then
    if [ "$REGION" = us-east-1 ]; then
      change s3api create-bucket --bucket "$bucket" >/dev/null
    else
      change s3api create-bucket --bucket "$bucket" --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null
    fi
  fi
  change s3api put-public-access-block --bucket "$bucket" --public-access-block-configuration \
    'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true' >/dev/null
  change s3api put-bucket-encryption --bucket "$bucket" --server-side-encryption-configuration \
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}' >/dev/null
  policy="$(jq -cn --arg bucket "$bucket" --arg trail "$trail_arn" --arg account "$account" '{
    Version: "2012-10-17", Statement: [
      {Effect: "Allow", Principal: {Service: "cloudtrail.amazonaws.com"}, Action: "s3:GetBucketAcl",
        Resource: ("arn:aws:s3:::" + $bucket), Condition: {StringEquals: {"aws:SourceArn": $trail}}},
      {Effect: "Allow", Principal: {Service: "cloudtrail.amazonaws.com"}, Action: "s3:PutObject",
        Resource: ("arn:aws:s3:::" + $bucket + "/AWSLogs/" + $account + "/*"),
        Condition: {StringEquals: {"aws:SourceArn": $trail, "s3:x-amz-acl": "bucket-owner-full-control"}}}
    ]}')"
  change s3api put-bucket-policy --bucket "$bucket" --policy "$policy" >/dev/null
  if [ "$(aws_ logs describe-log-groups --log-group-name-prefix "$TRAIL_LOG_GROUP" --query "logGroups[?logGroupName=='$TRAIL_LOG_GROUP'] | length(@)" --output text)" = 0 ]; then
    change logs create-log-group --log-group-name "$TRAIL_LOG_GROUP" >/dev/null
  fi
  change logs put-retention-policy --log-group-name "$TRAIL_LOG_GROUP" --retention-in-days 365 >/dev/null
  ensure_role "$TRAIL_ROLE" cloudtrail.amazonaws.com
  ensure_inline_policy "$TRAIL_ROLE" deliver-cloudtrail "$(jq -cn --arg log "$log_arn" '{
    Version: "2012-10-17", Statement: [{Effect: "Allow", Action: ["logs:CreateLogStream", "logs:PutLogEvents"], Resource: ($log + ":log-stream:*")}]
  }')"
  if aws_ cloudtrail get-trail --name "$TRAIL_NAME" >/dev/null 2>&1; then
    change cloudtrail update-trail --name "$TRAIL_NAME" --s3-bucket-name "$bucket" \
      --cloud-watch-logs-log-group-arn "${log_arn}:*" --cloud-watch-logs-role-arn "arn:aws:iam::${account}:role/${TRAIL_ROLE}" \
      --no-is-multi-region-trail --enable-log-file-validation >/dev/null
  else
    change cloudtrail create-trail --name "$TRAIL_NAME" --s3-bucket-name "$bucket" \
      --cloud-watch-logs-log-group-arn "${log_arn}:*" --cloud-watch-logs-role-arn "arn:aws:iam::${account}:role/${TRAIL_ROLE}" \
      --no-is-multi-region-trail --enable-log-file-validation >/dev/null
  fi
  change cloudtrail put-event-selectors --trail-name "$TRAIL_NAME" --event-selectors \
    '[{"ReadWriteType":"All","IncludeManagementEvents":true,"ExcludeManagementEventSources":[]}]' >/dev/null
  change cloudtrail start-logging --name "$TRAIL_NAME" >/dev/null
}

ensure_kms_alarm() {
  local name="$1" pattern="$2" topic="$3" threshold="$4"
  change logs put-metric-filter --log-group-name "$TRAIL_LOG_GROUP" --filter-name "${APP}-${name}" \
    --filter-pattern "$pattern" --metric-transformations "$(jq -cn --arg name "$name" --arg ns "$METRIC_NAMESPACE" \
      '[{metricName: $name, metricNamespace: $ns, metricValue: "1", defaultValue: 0}]')" >/dev/null
  ensure_alarm "$name" "$topic" --namespace "$METRIC_NAMESPACE" --metric-name "$name" \
    --statistic Sum --period 300 --evaluation-periods 1 --threshold "$threshold" --comparison-operator GreaterThanOrEqualToThreshold
}

ensure_server_alarm() {
  local topic="$1" arn id dimensions metrics errors requests
  case "$SERVER_FRONTEND" in
    apprunner)
      arn="$(aws_ apprunner list-services --query "ServiceSummaryList[?ServiceName=='$APP'].ServiceArn | [0]" --output text)"
      if { [ -z "$arn" ] || [ "$arn" = None ]; } && [ "$DRY_RUN" = 1 ]; then
        echo "change: server-5xx alarm after App Runner service $APP exists" >&2
        return 0
      fi
      if [ -z "$arn" ] || [ "$arn" = None ]; then
        echo "App Runner service $APP not found; set SERVER_FRONTEND=alb for ECS/ALB" >&2
        return 1
      fi
      id="${arn##*/}"
      dimensions="$(jq -cn --arg app "$APP" --arg id "$id" '[{Name:"ServiceName",Value:$app},{Name:"ServiceID",Value:$id}]')"
      metrics="AWS/AppRunner"; errors="5xxStatusResponses"; requests="Requests"
      ;;
    alb)
      if ! arn="$(aws_ elbv2 describe-load-balancers --names "$APP" --query 'LoadBalancers[0].LoadBalancerArn' --output text)"; then
        if [ "$DRY_RUN" = 1 ]; then
          echo "change: server-5xx alarm after load balancer $APP exists" >&2
          return 0
        fi
        return 1
      fi
      dimensions="$(jq -cn --arg lb "${arn#*loadbalancer/}" '[{Name:"LoadBalancer",Value:$lb}]')"
      metrics="AWS/ApplicationELB"; errors="HTTPCode_Target_5XX_Count"; requests="RequestCount"
      ;;
    *) echo "SERVER_FRONTEND must be apprunner or alb" >&2; return 1 ;;
  esac
  ensure_alarm server-5xx "$topic" --evaluation-periods 1 --threshold 2 --comparison-operator GreaterThanThreshold \
    --metrics "$(jq -cn --arg ns "$metrics" --arg errors "$errors" --arg requests "$requests" --argjson dims "$dimensions" '
      [{Id:"errors",ReturnData:false,MetricStat:{Metric:{Namespace:$ns,MetricName:$errors,Dimensions:$dims},Period:300,Stat:"Sum"}},
       {Id:"requests",ReturnData:false,MetricStat:{Metric:{Namespace:$ns,MetricName:$requests,Dimensions:$dims},Period:300,Stat:"Sum"}},
       {Id:"rate",ReturnData:true,Expression:"IF(requests>0,100*FILL(errors,0)/requests,0)",Label:"5xx percent"}]
    ')"
}

ensure_monitoring() {
  local account="$1" key="$2" topic queue match key_id
  topic="arn:aws:sns:${REGION}:${account}:${ALERT_TOPIC}"
  ensure_alert_topic "$topic"
  ensure_audit_trail "$account"
  key_id="${key##*/}"
  match="\$.eventSource = \"kms.amazonaws.com\" && (\$.resources[0].ARN = \"$key\" || \$.requestParameters.keyId = \"$key\" || \$.requestParameters.keyId = \"$key_id\" || \$.requestParameters.keyId = \"$DATA_KEY_ALIAS\")"
  ensure_kms_alarm kms-key-change "{ $match && (\$.eventName = \"DisableKey\" || \$.eventName = \"ScheduleKeyDeletion\" || \$.eventName = \"PutKeyPolicy\") }" "$topic" 1
  ensure_kms_alarm kms-unexpected-decrypt "{ $match && \$.eventName = \"Decrypt\" && (\$.userIdentity.sessionContext.sessionIssuer.arn NOT EXISTS || \$.userIdentity.sessionContext.sessionIssuer.arn != \"arn:aws:iam::${account}:role/${TASK_ROLE}\") }" "$topic" 1
  ensure_kms_alarm kms-decrypt-failures "{ $match && \$.eventName = \"Decrypt\" && \$.errorCode = * }" "$topic" 5
  ensure_kms_alarm kms-access-denied "{ $match && (\$.errorCode = \"AccessDenied\" || \$.errorCode = \"AccessDeniedException\") }" "$topic" 1
  for queue in "$DLQ" "$AI_DLQ" "$AI_BACKFILL_DLQ" "$OUTBOX_DLQ"; do
    ensure_alarm "${queue}-depth" "$topic" --namespace AWS/SQS --metric-name ApproximateNumberOfMessagesVisible \
      --dimensions "Name=QueueName,Value=$queue" --statistic Maximum --period 60 --evaluation-periods 1 \
      --threshold 1 --comparison-operator GreaterThanOrEqualToThreshold
  done
  ensure_server_alarm "$topic"
  note "monitoring notifications: $topic"
}
