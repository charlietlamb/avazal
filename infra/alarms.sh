#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-2}"
APP="${APP:-avazal-server}"
ALARM_EMAIL="${ALARM_EMAIL:-charlie@avazal.com}"
TOPIC="${TOPIC:-${APP}-alarms}"
UPTIME_CHECK="${UPTIME_CHECK:-1}"
UPTIME_HOST="${UPTIME_HOST:-api.avazal.com}"
LEDGER_UPTIME_PATH="${LEDGER_UPTIME_PATH:-/ledger/healthz/deep}"
UPTIME_PATH="${UPTIME_PATH:-/healthz/deep}"
UPTIME_REGION=us-east-1
UPTIME_CHECKERS='["us-east-1", "us-west-2", "eu-west-1"]'
QUEUE="${QUEUE:-mail-sync.fifo}"
QUEUE_MAX_AGE="${QUEUE_MAX_AGE:-1800}"
DLQS="${DLQS:-mail-sync-dlq.fifo mail-ai-dlq mail-ai-backfill-dlq mail-outbox-dlq}"
DRY_RUN="${DRY_RUN:-0}"

aws_() {
  aws --region "$REGION" "$@"
}

log() {
  local mode=""
  [ "$DRY_RUN" != 1 ] || mode=" (dry run)"
  echo "alarms${mode}: $*" >&2
}

change() {
  local region="$1"
  shift
  if [ "$DRY_RUN" = 1 ]; then
    log "would run: aws --region $region $*"
    echo dry-run
    return 0
  fi
  aws --region "$region" "$@"
}

ensure_topic() {
  local region="$1" arn
  arn="$(aws --region "$region" sns list-topics --query "Topics[?ends_with(TopicArn, ':$TOPIC')].TopicArn | [0]" --output text)"
  if [ -z "$arn" ] || [ "$arn" = None ]; then
    arn="$(change "$region" sns create-topic --name "$TOPIC" --query TopicArn --output text)"
    [ "$arn" != dry-run ] || arn="arn:aws:sns:${region}:$(aws_ sts get-caller-identity --query Account --output text):${TOPIC}"
  elif aws --region "$region" sns list-subscriptions-by-topic --topic-arn "$arn" \
    --query "Subscriptions[?Protocol=='email' && Endpoint=='$ALARM_EMAIL'] | length(@)" --output text | grep -qvx 0; then
    log "topic $arn notifies $ALARM_EMAIL"
    echo "$arn"
    return
  fi
  change "$region" sns subscribe --topic-arn "$arn" --protocol email --notification-endpoint "$ALARM_EMAIL" >/dev/null
  log "subscribed $ALARM_EMAIL to $arn; confirm the email AWS sends"
  echo "$arn"
}

alarm() {
  local region="$1" topic="$2" name="$3" description="$4" state
  shift 4
  state="$(aws --region "$region" cloudwatch describe-alarms --alarm-names "$name" \
    --query 'MetricAlarms[0].StateValue' --output text)"
  change "$region" cloudwatch put-metric-alarm --alarm-name "$name" --alarm-description "$description" \
    --alarm-actions "$topic" --ok-actions "$topic" "$@" >/dev/null
  if [ "$state" = None ]; then
    log "alarm $name created"
  else
    log "alarm $name updated (was $state)"
  fi
}

app_runner_metric() {
  local id="$1" name="$2" stat="$3" service_id="$4"
  jq -cn --arg id "$id" --arg name "$name" --arg stat "$stat" --arg app "$APP" --arg service "$service_id" '{
    Id: $id, ReturnData: false,
    MetricStat: {Period: 300, Stat: $stat, Metric: {Namespace: "AWS/AppRunner", MetricName: $name,
      Dimensions: [{Name: "ServiceName", Value: $app}, {Name: "ServiceID", Value: $service}]}}
  }'
}

service_id() {
  local id
  id="$(aws_ apprunner list-services \
    --query "ServiceSummaryList[?ServiceName=='$APP'].ServiceId | [0]" --output text)"
  [ -n "$id" ] && [ "$id" != None ] || { log "App Runner service $APP not found"; exit 1; }
  echo "$id"
}

ensure_service_alarms() {
  local topic="$1" service_id="$2" dimensions
  dimensions=(--namespace AWS/AppRunner --dimensions "Name=ServiceName,Value=$APP" "Name=ServiceID,Value=$service_id")

  alarm "$REGION" "$topic" "${APP}-5xx-count" "25+ 5xx responses in 5 minutes" "${dimensions[@]}" \
    --metric-name 5xxStatusResponses --statistic Sum --period 300 --evaluation-periods 1 \
    --threshold 25 --comparison-operator GreaterThanOrEqualToThreshold --treat-missing-data notBreaching

  alarm "$REGION" "$topic" "${APP}-5xx-rate" "Over 5% of requests returned 5xx for 10 minutes" \
    --evaluation-periods 2 --threshold 5 --comparison-operator GreaterThanThreshold --treat-missing-data notBreaching \
    --metrics "$(jq -cn --argjson errors "$(app_runner_metric errors 5xxStatusResponses Sum "$service_id")" \
      --argjson requests "$(app_runner_metric requests Requests Sum "$service_id")" '[$errors, $requests,
        {Id: "rate", Label: "5xx %", ReturnData: true,
          Expression: "IF(requests >= 20, 100 * FILL(errors, 0) / requests, 0)"}]')"

  alarm "$REGION" "$topic" "${APP}-memory-high" "Memory above 85% for 10 minutes" "${dimensions[@]}" \
    --metric-name MemoryUtilization --statistic Average --period 300 --evaluation-periods 2 \
    --threshold 85 --comparison-operator GreaterThanThreshold --treat-missing-data notBreaching

  alarm "$REGION" "$topic" "${APP}-cpu-high" "CPU above 90% for 15 minutes" "${dimensions[@]}" \
    --metric-name CPUUtilization --statistic Average --period 300 --evaluation-periods 3 \
    --threshold 90 --comparison-operator GreaterThanThreshold --treat-missing-data notBreaching
}

ensure_crash_alarm() {
  local topic="$1" service_id="$2" group filter="${APP}-container-exits"
  group="/aws/apprunner/${APP}/${service_id}/service"
  change "$REGION" logs put-metric-filter --log-group-name "$group" --filter-name "$filter" \
    --filter-pattern '"Container exit code"' \
    --metric-transformations "metricName=ContainerExits,metricNamespace=Avazal/${APP},metricValue=1,defaultValue=0" >/dev/null
  log "metric filter $filter on $group"
  alarm "$REGION" "$topic" "${APP}-container-exit" "The server process exited (OOM kill 137 or crash); see $group" \
    --namespace "Avazal/${APP}" --metric-name ContainerExits --statistic Sum --period 300 --evaluation-periods 1 \
    --threshold 1 --comparison-operator GreaterThanOrEqualToThreshold --treat-missing-data notBreaching
}

ensure_queue_alarms() {
  local topic="$1" dlq
  for dlq in $DLQS; do
    alarm "$REGION" "$topic" "${APP}-dlq-${dlq%.fifo}" "Dead jobs in $dlq: bash infra/redrive-dlq.sh inspect $dlq" \
      --namespace AWS/SQS --dimensions "Name=QueueName,Value=$dlq" \
      --metric-name ApproximateNumberOfMessagesVisible --statistic Maximum --period 300 --evaluation-periods 1 \
      --threshold 0 --comparison-operator GreaterThanThreshold --treat-missing-data notBreaching
  done
  alarm "$REGION" "$topic" "${APP}-${QUEUE%.fifo}-backlog" \
    "Oldest $QUEUE message older than $((QUEUE_MAX_AGE / 60)) minutes for 15 minutes" \
    --namespace AWS/SQS --dimensions "Name=QueueName,Value=$QUEUE" \
    --metric-name ApproximateAgeOfOldestMessage --statistic Maximum --period 300 --evaluation-periods 3 \
    --threshold "$QUEUE_MAX_AGE" --comparison-operator GreaterThanThreshold --treat-missing-data notBreaching
}

custom_metric() {
  local id="$1" namespace="$2" name="$3" period="$4" dimensions="${5:-[]}"
  jq -cn --arg id "$id" --arg namespace "$namespace" --arg name "$name" --argjson period "$period" \
    --argjson dimensions "$dimensions" '{
    Id: $id, ReturnData: false,
    MetricStat: {Period: $period, Stat: "Sum",
      Metric: {Namespace: $namespace, MetricName: $name, Dimensions: $dimensions}}
  }'
}

ensure_jev_alarms() {
  local topic="$1" linked_ok='[{"Name": "Meter", "Value": "links"}, {"Name": "Outcome", "Value": "ok"}]'

  alarm "$REGION" "$topic" "${APP}-jev-error-rate" \
    "Over 10% of Jev calls failed for 15 minutes; filter the application log for \"jev call\" level=WARN" \
    --evaluation-periods 3 --threshold 10 --comparison-operator GreaterThanThreshold --treat-missing-data notBreaching \
    --metrics "$(jq -cn --argjson errors "$(custom_metric errors Avazal/Jev Errors 300)" \
      --argjson calls "$(custom_metric calls Avazal/Jev Calls 300)" '[$errors, $calls,
        {Id: "rate", Label: "Jev error %", ReturnData: true,
          Expression: "IF(calls >= 5, 100 * FILL(errors, 0) / calls, 0)"}]')"

  alarm "$REGION" "$topic" "${APP}-ledger-judge-silent" \
    "20+ link jobs reached the judge in an hour but no Jev call succeeded; check \"ledger judge step\" outcomes and healthz/deep jev" \
    --evaluation-periods 1 --threshold 1 --comparison-operator GreaterThanOrEqualToThreshold --treat-missing-data notBreaching \
    --metrics "$(jq -cn --argjson steps "$(custom_metric steps Avazal/Ledger JudgeSteps 3600)" \
      --argjson ok "$(custom_metric ok Avazal/Jev Calls 3600 "$linked_ok")" '[$steps, $ok,
        {Id: "silent", Label: "judge silent", ReturnData: true,
          Expression: "IF(FILL(steps, 0) >= 20 AND FILL(ok, 0) == 0, 1, 0)"}]')"
}

ensure_jev_dashboard() {
  local name="${APP}-jev" meters='["links", "asks", "classify", "ambient", "same_thing", "github_fit"]'
  change "$REGION" cloudwatch put-dashboard --dashboard-name "$name" --dashboard-body "$(jq -cn \
    --arg region "$REGION" --argjson meters "$meters" '
    def graph($title; $namespace; $metric; $stat):
      {type: "metric", width: 12, height: 6, properties: {title: $title, region: $region, stat: $stat, period: 300,
        metrics: [$meters[] | [$namespace, $metric, "Meter", .]]}};
    {widgets: [
      graph("Jev calls by meter"; "Avazal/Jev"; "Calls"; "Sum"),
      graph("Jev errors by meter"; "Avazal/Jev"; "Errors"; "Sum"),
      graph("Jev latency p95 (ms)"; "Avazal/Jev"; "LatencyMs"; "p95"),
      graph("Jev spend (USD)"; "Avazal/Jev"; "SpendUsd"; "Sum"),
      graph("Jev input tokens"; "Avazal/Jev"; "InputTokens"; "Sum"),
      {type: "metric", width: 12, height: 6, properties: {title: "Link judge funnel", region: $region, stat: "Sum",
        period: 3600, metrics: [["off", "no_source", "no_candidates", "called", "failed", "unmetered", "safeguard"][]
          | ["Avazal/Ledger", "JudgeSteps", "Outcome", .]]}}
    ]}')" >/dev/null
  log "dashboard $name"
}

ensure_uptime_check() {
  local host="$1" path="$2" name="$3" id
  id="$(aws route53 list-health-checks --query "HealthChecks[?HealthCheckConfig.FullyQualifiedDomainName=='$host' \
    && HealthCheckConfig.ResourcePath=='$path'].Id | [0]" --output text)"
  if [ -z "$id" ] || [ "$id" = None ]; then
    id="$(change "$UPTIME_REGION" route53 create-health-check --caller-reference "${name}-$(date +%s)" \
      --health-check-config "$(jq -cn --arg host "$host" --arg path "$path" --argjson regions "$UPTIME_CHECKERS" '{
        Type: "HTTPS", FullyQualifiedDomainName: $host, ResourcePath: $path, Port: 443,
        RequestInterval: 30, FailureThreshold: 3, EnableSNI: true, Regions: $regions}')" \
      --query HealthCheck.Id --output text)"
    change "$UPTIME_REGION" route53 change-tags-for-resource --resource-type healthcheck --resource-id "$id" \
      --add-tags "Key=Name,Value=${name}" >/dev/null
    log "route 53 health check $id"
  fi
  alarm "$UPTIME_REGION" "$(ensure_topic "$UPTIME_REGION")" "$name" \
    "Server down: https://${host}${path} failing from Route 53 checkers for 3 minutes" \
    --namespace AWS/Route53 --dimensions "Name=HealthCheckId,Value=$id" \
    --metric-name HealthCheckStatus --statistic Minimum --period 60 --evaluation-periods 3 \
    --threshold 1 --comparison-operator LessThanThreshold --treat-missing-data breaching
}

main() {
  local topic service
  topic="$(ensure_topic "$REGION")"
  service="$(service_id)"
  ensure_service_alarms "$topic" "$service"
  ensure_crash_alarm "$topic" "$service"
  ensure_queue_alarms "$topic"
  ensure_jev_alarms "$topic"
  ensure_jev_dashboard
  if [ "$UPTIME_CHECK" = 1 ]; then
    ensure_uptime_check "$UPTIME_HOST" "$UPTIME_PATH" "${APP}-uptime"
    ensure_uptime_check "$UPTIME_HOST" "$LEDGER_UPTIME_PATH" "${APP}-ledger-uptime"
  else
    log "UPTIME_CHECK=0: no alarm fires when the server is down"
  fi
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
