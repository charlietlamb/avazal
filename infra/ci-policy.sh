#!/usr/bin/env bash
set -euo pipefail

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$INFRA/server.sh"

UPTIME_REGION=us-east-1

allowed() {
  local user_arn="$1" resource="$2"
  shift 2
  aws_ iam simulate-principal-policy --policy-source-arn "$user_arn" --action-names "$@" \
    --resource-arns "$resource" --query 'EvaluationResults[].[EvalActionName, EvalDecision]' --output text
}

verify() {
  local account="$1" user_arn results
  user_arn="arn:aws:iam::${account}:user/${CI_USER}"
  results="$(
    allowed "$user_arn" "arn:aws:cloudwatch:${REGION}:${account}:alarm:${APP}-jev-error-rate" \
      cloudwatch:DescribeAlarms cloudwatch:PutMetricAlarm
    allowed "$user_arn" "arn:aws:cloudwatch:${UPTIME_REGION}:${account}:alarm:${APP}-uptime" \
      cloudwatch:DescribeAlarms cloudwatch:PutMetricAlarm
    allowed "$user_arn" "arn:aws:cloudwatch::${account}:dashboard/${APP}-jev" cloudwatch:PutDashboard
    allowed "$user_arn" "arn:aws:logs:${REGION}:${account}:log-group:/aws/apprunner/${APP}/x/service" logs:PutMetricFilter
    allowed "$user_arn" "arn:aws:sns:${REGION}:${account}:${APP}-alarms" \
      sns:CreateTopic sns:Subscribe sns:ListSubscriptionsByTopic
    allowed "$user_arn" "arn:aws:sns:${UPTIME_REGION}:${account}:${APP}-alarms" \
      sns:CreateTopic sns:Subscribe sns:ListSubscriptionsByTopic
    allowed "$user_arn" "arn:aws:route53:::healthcheck/x" route53:ChangeTagsForResource
    allowed "$user_arn" "*" sns:ListTopics route53:ListHealthChecks route53:CreateHealthCheck apprunner:ListServices
  )"
  echo "$results" >&2
  if grep -qv allowed <<<"$results"; then
    echo "$CI_USER is missing permissions infra/alarms.sh needs" >&2
    exit 1
  fi
  note "$CI_USER can run infra/alarms.sh"
}

main() {
  local account data_key
  account="$(account_id)"
  data_key="$(kms_key_arn "$DATA_KEY_ALIAS")"
  [ -n "$data_key" ] && [ "$data_key" != None ] || { echo "KMS key $DATA_KEY_ALIAS not found" >&2; exit 1; }
  ensure_customer_policy "deploy-${APP}" "$(ci_policy "$account" "$data_key")"
  ensure_user_policy "$CI_USER" "arn:aws:iam::${account}:policy/deploy-${APP}"
  [ "$DRY_RUN" = 1 ] || verify "$account"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
