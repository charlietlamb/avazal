#!/usr/bin/env bash
set -euo pipefail

prefix="${QUEUE_PREFIX:-mail}"
read -r -a sqs <<<"${SQS_CLI:-awslocal sqs}"

create_with_dlq() {
  local name="$1" dlq="$2" kind="$3" dlq_url dlq_arn redrive
  dlq_url="$("${sqs[@]}" create-queue \
    --queue-name "$dlq" \
    --attributes "{${kind%,}}" \
    --query QueueUrl --output text)"
  dlq_arn="$("${sqs[@]}" get-queue-attributes \
    --queue-url "$dlq_url" \
    --attribute-names QueueArn \
    --query Attributes.QueueArn --output text)"
  redrive="{\\\"deadLetterTargetArn\\\":\\\"${dlq_arn}\\\",\\\"maxReceiveCount\\\":\\\"5\\\"}"
  "${sqs[@]}" create-queue \
    --queue-name "$name" \
    --attributes "{${kind}\"VisibilityTimeout\":\"60\",\"RedrivePolicy\":\"${redrive}\"}" \
    >/dev/null
}

create_with_dlq "${prefix}-sync.fifo" "${prefix}-sync-dlq.fifo" '"FifoQueue":"true",'
create_with_dlq "${prefix}-ai" "${prefix}-ai-dlq" ''
create_with_dlq "${prefix}-ai-backfill" "${prefix}-ai-backfill-dlq" ''
create_with_dlq "${prefix}-outbox" "${prefix}-outbox-dlq" ''
