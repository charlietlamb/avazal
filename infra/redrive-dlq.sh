#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-2}"
DRY_RUN="${DRY_RUN:-1}"
PEEK="${PEEK:-10}"
RATE="${RATE:-5}"

aws_() {
  aws --region "$REGION" "$@"
}

log() {
  local mode=""
  [ "$DRY_RUN" != 1 ] || mode=" (dry run; DRY_RUN=0 applies)"
  echo "redrive-dlq${mode}: $*" >&2
}

change() {
  if [ "$DRY_RUN" = 1 ]; then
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

inspect() {
  local url="$1"
  log "$url: $(depth "$url"); oldest $PEEK below (sent, receives, group, job)"
  aws_ sqs receive-message --queue-url "$url" --max-number-of-messages "$PEEK" --visibility-timeout 0 \
    --message-system-attribute-names All --output json \
    | jq -r '.Messages // [] | .[] | [
        (.Attributes.SentTimestamp | tonumber / 1000 | floor | todate),
        .Attributes.ApproximateReceiveCount,
        (.Attributes.MessageGroupId // "-"),
        ((.Body | fromjson? | ._tag) // "unparsed")
      ] | @tsv'
}

main() {
  local action="${1:-}" name="${2:-}" url arn
  [ -n "$name" ] || usage
  url="$(aws_ sqs get-queue-url --queue-name "$name" --query QueueUrl --output text)"
  arn="$(aws_ sqs get-queue-attributes --queue-url "$url" --attribute-names QueueArn --query Attributes.QueueArn --output text)"
  case "$action" in
    inspect) inspect "$url" ;;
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
