#!/usr/bin/env bash
set -euo pipefail

alias_name="alias/${KMS_ALIAS:-avazal-data}"
key_id="${KMS_DEV_KEY_ID:-00000000-0000-4000-8000-00000000da7a}"
read -r -a kms <<<"${KMS_CLI:-awslocal kms}"

if ! "${kms[@]}" describe-key --key-id "$key_id" >/dev/null 2>&1; then
  "${kms[@]}" create-key \
    --description "Avazal data master key (local only)" \
    --tags "TagKey=_custom_id_,TagValue=$key_id" \
      "TagKey=_custom_key_material_,TagValue=$(printf 'avazal-local-dev-kms-key-32bytes' | base64)" \
    >/dev/null
fi
if ! "${kms[@]}" describe-key --key-id "$alias_name" >/dev/null 2>&1; then
  "${kms[@]}" create-alias --alias-name "$alias_name" --target-key-id "$key_id" >/dev/null
fi
