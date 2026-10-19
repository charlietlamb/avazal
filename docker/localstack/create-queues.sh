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

ai_dlq_url="$(awslocal sqs create-queue \
  --queue-name mail-ai-dlq \
  --query QueueUrl --output text)"
ai_dlq_arn="$(awslocal sqs get-queue-attributes \
  --queue-url "$ai_dlq_url" \
  --attribute-names QueueArn \
  --query Attributes.QueueArn --output text)"

awslocal sqs create-queue \
  --queue-name mail-ai \
  --attributes "{\"VisibilityTimeout\":\"60\",\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"${ai_dlq_arn}\\\",\\\"maxReceiveCount\\\":\\\"5\\\"}\"}" \
  >/dev/null

ai_backfill_dlq_url="$(awslocal sqs create-queue \
  --queue-name mail-ai-backfill-dlq \
  --query QueueUrl --output text)"
ai_backfill_dlq_arn="$(awslocal sqs get-queue-attributes \
  --queue-url "$ai_backfill_dlq_url" \
  --attribute-names QueueArn \
  --query Attributes.QueueArn --output text)"

awslocal sqs create-queue \
  --queue-name mail-ai-backfill \
  --attributes "{\"VisibilityTimeout\":\"60\",\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"${ai_backfill_dlq_arn}\\\",\\\"maxReceiveCount\\\":\\\"5\\\"}\"}" \
  >/dev/null
