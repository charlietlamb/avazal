#!/usr/bin/env bash
set -euo pipefail

script="$(dirname "${BASH_SOURCE[0]}")/redrive-dlq.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export PATH="$tmp:$PATH" AWS_REGION=us-east-2 AWS_CALLS="$tmp/calls"

cat > "$tmp/aws" <<'AWS'
#!/usr/bin/env bash
set -euo pipefail

[ "$1 $2" = '--region us-east-2' ]
shift 2
printf '%s %s\n' "$1" "$2" >> "$AWS_CALLS"
case "$*" in
  'sqs get-queue-url --queue-name fixture-dlq.fifo --query QueueUrl --output text')
    echo 'https://sqs.example.invalid/000000000000/fixture-dlq.fifo'
    ;;
  'sqs get-queue-attributes '*--attribute-names' ApproximateNumberOfMessages ApproximateNumberOfMessagesNotVisible '*)
    printf '12\t3\n'
    ;;
  'sqs get-queue-attributes '*--attribute-names' QueueArn '*)
    echo 'arn:aws:sqs:us-east-2:000000000000:fixture-dlq.fifo'
    ;;
  'cloudwatch get-metric-statistics --namespace AWS/SQS --metric-name ApproximateAgeOfOldestMessage --dimensions Name=QueueName,Value=fixture-dlq.fifo --start-time '*--end-time*' --period 60 --statistics Maximum --output json')
    case "$METRIC" in
      sparse) echo '{"Datapoints":[{"Maximum":130},{"Maximum":45}]}' ;;
      zero) jq -n '{Datapoints: [range(15) | {Maximum: 0}]}' ;;
      missing) echo '{"Datapoints":[]}' ;;
      denied) exit 254 ;;
      *) exit 97 ;;
    esac
    ;;
  'sqs start-message-move-task --source-arn arn:aws:sqs:us-east-2:000000000000:fixture-dlq.fifo --max-number-of-messages-per-second 5' | 'sqs purge-queue --queue-url https://sqs.example.invalid/000000000000/fixture-dlq.fifo')
    [ "$DRY_RUN" = 0 ]
    ;;
  *) exit 97 ;;
esac
AWS
chmod +x "$tmp/aws"

assert_contains() {
  if [[ $output != *"$1"* ]]; then
    printf 'Expected %s in output:\n%s\n' "$1" "$output" >&2
    exit 1
  fi
}

assert_calls() {
  printf '%s\n' "$@" | diff -u - "$AWS_CALLS"
}

for metric in sparse zero missing denied; do
  : > "$AWS_CALLS"
  output="$(METRIC="$metric" DRY_RUN=0 bash "$script" inspect fixture-dlq.fifo 2>&1)"
  assert_calls 'sqs get-queue-url' 'sqs get-queue-attributes' 'cloudwatch get-metric-statistics'
  assert_contains 'approximate depth: 12 visible, 3 in flight'
  case "$metric" in
    sparse)
      assert_contains '130s maximum over the last 15 completed minutes'
      assert_contains 'sparse: 2/15 one-minute datapoints'
      ;;
    zero)
      assert_contains '0s maximum over the last 15 completed minutes'
      assert_contains '15/15 one-minute datapoints'
      ;;
    missing) assert_contains 'unknown (no datapoints' ;;
    denied) assert_contains 'unknown (metric unavailable)' ;;
  esac
done

for action in redrive purge; do
  case "$action" in
    redrive) operation=start-message-move-task ;;
    purge) operation=purge-queue ;;
  esac
  for mode in '' 1 typo; do
    : > "$AWS_CALLS"
    output="$(DRY_RUN="$mode" RATE=5 bash "$script" "$action" fixture-dlq.fifo 2>&1)"
    assert_contains "would run: aws --region us-east-2 sqs $operation"
    assert_calls 'sqs get-queue-url' 'sqs get-queue-attributes' 'sqs get-queue-attributes'
  done

  : > "$AWS_CALLS"
  DRY_RUN=0 RATE=5 bash "$script" "$action" fixture-dlq.fifo 2>"$tmp/apply-log"
  assert_calls 'sqs get-queue-url' 'sqs get-queue-attributes' 'sqs get-queue-attributes' "sqs $operation"
done

echo 'DLQ metadata and write guard fixtures passed'
