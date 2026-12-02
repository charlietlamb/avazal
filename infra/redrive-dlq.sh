#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-2}"
DRY_RUN="${DRY_RUN:-1}"
RATE="${RATE:-5}"

aws_() {
  aws --region "$REGION" "$@"
}

log() {
  local mode=""
  [ "$DRY_RUN" = 0 ] || mode=" (dry run; DRY_RUN=0 applies)"
  echo "redrive-dlq${mode}: $*" >&2
}

change() {
  if [ "$DRY_RUN" != 0 ]; then
    log "would run: aws --region $REGION $*"
    return 0
  fi
  aws_ "$@"
}

usage() {
  echo "Usage: [DRY_RUN=0] bash infra/redrive-dlq.sh inspect|redrive|status|purge <dlq name>" >&2
  exit 1
}

depth() {
  aws_ sqs get-queue-attributes --queue-url "$1" \
    --attribute-names ApproximateNumberOfMessages ApproximateNumberOfMessagesNotVisible \
    --query 'Attributes.[ApproximateNumberOfMessages, ApproximateNumberOfMessagesNotVisible]' --output text \
    | awk '{print $1 " visible, " $2 " in flight"}'
}

oldest_age() {
  local name="$1" start end stats count maximum
  if ! read -r start end < <(jq -nr '
    (now / 60 | floor * 60) as $end |
    [$end - 900, $end] | map(strftime("%Y-%m-%dT%H:%M:%SZ")) | @tsv
  ') || ! stats="$(aws_ cloudwatch get-metric-statistics --namespace AWS/SQS \
      --metric-name ApproximateAgeOfOldestMessage --dimensions "Name=QueueName,Value=$name" \
      --start-time "$start" --end-time "$end" --period 60 --statistics Maximum --output json 2>/dev/null \
      | jq -er '.Datapoints | map(.Maximum | numbers) | [length, max] | @tsv')" ||
    ! read -r count maximum <<< "$stats"; then
    echo "ApproximateAgeOfOldestMessage: unknown (metric unavailable)"
  elif [ "$count" = 0 ]; then
    echo "ApproximateAgeOfOldestMessage: unknown (no datapoints in the last 15 completed minutes)"
  else
    local coverage="$count/15 one-minute datapoints"
    [ "$count" -ge 15 ] || coverage="sparse: $coverage"
    echo "ApproximateAgeOfOldestMessage: ${maximum}s maximum over the last 15 completed minutes ($coverage; DLQ age since transfer, not original send age)"
  fi
}

inspect() {
  local name="$1" url="$2" counts
  counts="$(depth "$url")"
  echo "$name: approximate depth: $counts"
  oldest_age "$name"
}

main() {
  local action="${1:-}" name="${2:-}" url arn
  [ -n "$name" ] || usage
  url="$(aws_ sqs get-queue-url --queue-name "$name" --query QueueUrl --output text)"
  if [ "$action" = inspect ]; then
    inspect "$name" "$url"
    return
  fi
  arn="$(aws_ sqs get-queue-attributes --queue-url "$url" --attribute-names QueueArn --query Attributes.QueueArn --output text)"
  case "$action" in
    redrive)
      log "$name: $(depth "$url"); moving them back to the queue they came from at $RATE a second"
      change sqs start-message-move-task --source-arn "$arn" --max-number-of-messages-per-second "$RATE"
      ;;
    status) aws_ sqs list-message-move-tasks --source-arn "$arn" --output table ;;
    purge)
      log "$name: $(depth "$url"); deleting them for good"
      change sqs purge-queue --queue-url "$url"
      ;;
    *) usage ;;
  esac
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
