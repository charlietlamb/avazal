#!/usr/bin/env bash
set -euo pipefail

dlq_url="$(awslocal sqs create-queue \
  --queue-name mail-sync-dlq.fifo \
  --attributes FifoQueue=true \
  --query QueueUrl --output text)"
dlq_arn="$(awslocal sqs get-queue-attributes \
  --queue-url "$dlq_url" \
  --attribute-names QueueArn \
  --query Attributes.QueueArn --output text)"

awslocal sqs create-queue \
  --queue-name mail-sync.fifo \
  --attributes "{\"FifoQueue\":\"true\",\"VisibilityTimeout\":\"60\",\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"${dlq_arn}\\\",\\\"maxReceiveCount\\\":\\\"5\\\"}\"}" \
  >/dev/null
