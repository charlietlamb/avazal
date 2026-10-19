#!/usr/bin/env bash
set -euo pipefail

prefix="${QUEUE_PREFIX:-mail}"
read -r -a s3api <<<"${S3_CLI:-awslocal s3api}"
bucket="${prefix}-attachments"

if ! "${s3api[@]}" head-bucket --bucket "$bucket" >/dev/null 2>&1; then
  "${s3api[@]}" create-bucket --bucket "$bucket" \
    --create-bucket-configuration LocationConstraint="${AWS_DEFAULT_REGION:-us-east-2}" >/dev/null
fi
"${s3api[@]}" put-bucket-cors --bucket "$bucket" --cors-configuration '{
  "CORSRules": [{
    "AllowedOrigins": ["*"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3000
  }]
}'
