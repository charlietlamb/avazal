#!/usr/bin/env bash
set -euo pipefail

alias_name="alias/${KMS_ALIAS:-avazal-data}"
read -r -a kms <<<"${KMS_CLI:-awslocal kms}"

if ! "${kms[@]}" describe-key --key-id "$alias_name" >/dev/null 2>&1; then
  key_id="$("${kms[@]}" create-key \
    --description "Avazal data master key (local)" \
    --query KeyMetadata.KeyId --output text)"
  "${kms[@]}" create-alias --alias-name "$alias_name" --target-key-id "$key_id" \
    >/dev/null 2>&1 || true
fi
