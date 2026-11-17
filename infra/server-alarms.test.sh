#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/server.sh"
CALLS="$(mktemp)"
trap 'rm -f "$CALLS" "$CHANGE_LOG"' EXIT
export CALLS

aws_() {
  case "$1 $2" in
    'logs describe-log-groups') echo "${EXISTS:-0}" ;;
    's3api head-bucket'|'cloudtrail get-trail') [ "${EXISTS:-0}" = 1 ] ;;
    'sns list-subscriptions-by-topic') echo '{"Subscriptions":[]}' ;;
    'apprunner list-services') echo "${SERVICE_ARN:-arn:aws:apprunner:us-east-2:123456789012:service/avazal-server/service-id}" ;;
    'elbv2 describe-load-balancers') echo 'arn:aws:elasticloadbalancing:us-east-2:123456789012:loadbalancer/app/avazal-server/lb-id' ;;
    *) echo "unexpected read: $*" >&2; return 1 ;;
  esac
}
change() {
  printf '%s\n' "$(jq -cn --args '$ARGS.positional' -- "$@")" >>"$CALLS"
}
ensure_role() { :; }
ensure_inline_policy() { jq -e . <<<"$3" >/dev/null; }

SERVER_FRONTEND=apprunner
ALERT_EMAIL=alerts@example.com
ensure_monitoring 123456789012 arn:aws:kms:us-east-2:123456789012:key/key-id
jq -es 'map(select(.[0:2] == ["cloudwatch","put-metric-alarm"])) | length == 9' "$CALLS" >/dev/null
jq -es 'any(.[]; .[0:2] == ["cloudtrail","create-trail"]) and any(.[]; .[0:2] == ["sns","subscribe"])' "$CALLS" >/dev/null
while IFS= read -r metrics; do jq -e 'length == 3 and .[2].Expression == "IF(requests>0,100*FILL(errors,0)/requests,0)"' <<<"$metrics" >/dev/null; done < <(
  jq -r 'select(index("--metrics")) | .[index("--metrics") + 1]' "$CALLS"
)
echo 'PASS: new trail, SNS email, four KMS alarms, four DLQ alarms, App Runner rate math'

EXISTS=1
ALERT_EMAIL=""
SERVER_FRONTEND=alb
ensure_monitoring 123456789012 arn:aws:kms:us-east-2:123456789012:key/key-id
jq -es 'any(.[]; .[0:2] == ["cloudtrail","update-trail"])' "$CALLS" >/dev/null
echo 'PASS: existing trail reconciled, optional email omitted, ALB supported'

SERVICE_ARN=None
SERVER_FRONTEND=apprunner
if ensure_server_alarm arn:aws:sns:us-east-2:123456789012:avazal-alerts; then
  echo 'FAIL: missing service accepted' >&2
  exit 1
fi
echo 'PASS: missing App Runner service fails explicitly'
