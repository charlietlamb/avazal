#!/usr/bin/env bash
set -euo pipefail

source="$1"
applications="$2"
backup="$3"
name=$(basename "$source")
mkdir -p "$backup"
stage=$(mktemp -d "$applications/.avazal-update.XXXXXX")
cp -cR "$source" "$stage/$name" 2>/dev/null || ditto "$source" "$stage/$name"
codesign --verify --deep --strict "$stage/$name"
if [[ -d "$applications/$name" ]]; then
  rm -rf "${backup:?}/$name"
  mv "$applications/$name" "$backup/$name"
fi
if ! mv "$stage/$name" "$applications/$name"; then
  mv "$backup/$name" "$applications/$name"
  exit 1
fi
rmdir "$stage"
