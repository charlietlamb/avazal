#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source scripts/trace.sh
source="$1"
applications="$2"
backup="$3"
name=$(basename "$source")
mkdir -p "$backup" "$applications"
stage=$(mktemp -d "$applications/.avazal-update.XXXXXX")
trap 'rm -rf "$stage"' EXIT
span "stage:$name" mv "$source" "$stage/$name" 2>/dev/null || span "stage:$name" ditto "$source" "$stage/$name"
# Nested code is cloned unchanged from a shell that passed --deep when it was cached;
# the outer seal covers what repacking replaced.
span "verify:$name" codesign --verify --strict "$stage/$name"
if [[ -d "$applications/$name" ]]; then
  rm -rf "${backup:?}/$name"
  mv "$applications/$name" "$backup/$name"
fi
if ! mv "$stage/$name" "$applications/$name"; then
  mv "$backup/$name" "$applications/$name"
  exit 1
fi
