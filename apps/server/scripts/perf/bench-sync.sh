#!/usr/bin/env bash
set -euo pipefail

HEAD_ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
TRUNK_ROOT="${TRUNK_ROOT:?set TRUNK_ROOT to a trunk worktree}"
RUNS="${RUNS:-5}"
export SEED="${SEED:-2000}" SENDS="${SENDS:-20}"
RESULTS="$(mktemp)"
trap 'rm -f "$RESULTS"' EXIT

LOCALSTACK="http://127.0.0.1:4566"
PREFIX="bench$$"
cd "$HEAD_ROOT"
docker compose up -d --no-recreate --wait postgres localstack >/dev/null 2>&1
AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test QUEUE_PREFIX="$PREFIX" \
  SQS_CLI="aws --endpoint-url $LOCALSTACK --region us-east-2 sqs" \
  bash docker/localstack/create-queues.sh >/dev/null
AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test QUEUE_PREFIX="$PREFIX" \
  S3_CLI="aws --endpoint-url $LOCALSTACK --region us-east-2 s3api" \
  bash docker/localstack/create-buckets.sh >/dev/null
QUEUES="$LOCALSTACK/000000000000/$PREFIX"
export AI_QUEUE_URL="$QUEUES-ai" AI_BACKFILL_QUEUE_URL="$QUEUES-ai-backfill"
export OUTBOX_QUEUE_URL="$QUEUES-outbox" ATTACHMENTS_BUCKET="$PREFIX-attachments"
export AWS_ENDPOINT_URL_S3="$LOCALSTACK"
export ANTHROPIC_API_KEY=bench-unused TYPESAFE_API_KEY=bench-unused

lane() {
  local label="$1" root="$2" out
  out="$(bash "$root/apps/server/scripts/perf/sync-lane.sh" 2>&1)" || {
    echo "$out" | tail -20 >&2
    exit 1
  }
  local rate p50
  rate="$(echo "$out" | sed -n 's/.*headers_per_minute=\([0-9]*\).*/\1/p')"
  p50="$(echo "$out" | sed -n 's/^synced latency.* p50=\([0-9.]*\)s.*/\1/p')"
  echo "$label $rate $p50" | tee -a "$RESULTS"
}

for run in $(seq 1 "$RUNS"); do
  echo "== run $run"
  lane trunk "$TRUNK_ROOT"
  lane head "$HEAD_ROOT"
done

python3 - "$RESULTS" <<'PY'
import statistics, sys
rows = [line.split() for line in open(sys.argv[1]) if line.strip()]
def median(label, column):
    return statistics.median(float(row[column]) for row in rows if row[0] == label)
backfill = median("head", 1) / median("trunk", 1)
incremental = median("head", 2) / median("trunk", 2)
print(f"backfill headers/min head/trunk={backfill:.2f} (budget >= 0.90)")
print(f"incremental p50 head/trunk={incremental:.2f} (budget <= 1.10)")
raise SystemExit(0 if backfill >= 0.9 and incremental <= 1.1 else 1)
PY
