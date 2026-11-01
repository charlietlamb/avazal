#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
version="${1:?Usage: release.sh <version>}"
bucket="${AVAZAL_DOWNLOADS_BUCKET:-avazal-downloads}"
distribution="${AVAZAL_DOWNLOADS_DISTRIBUTION:-E1FUA606LPSZ1H}"
feed="https://downloads.avazal.com/mac"
out=release/publish
fresh="public, max-age=60"
immutable="public, max-age=31536000, immutable"

published=$(curl -fsS "$feed/release.json" 2>/dev/null | sed -n 's/.*"version":"\([^"]*\)".*/\1/p' || true)
if [[ -n "$published" && "$(printf '%s\n%s\n' "$published" "$version" | sort -V | tail -1)" != "$version" || "$published" == "$version" ]]; then
  echo "Version $version must be newer than the published $published." >&2
  exit 1
fi

rm -rf "$out"
AVAZAL_VERSION="$version" AVAZAL_UPDATE_URL="$feed" \
  AVAZAL_API_URL="${AVAZAL_API_URL:-https://api.avazal.com}" \
  AVAZAL_WEB_URL="${AVAZAL_WEB_URL:-https://www.avazal.com}" \
  bash scripts/package-local.sh release

for arch in arm64 x64; do
  codesign --verify --deep --strict "$out/mac$([[ $arch == x64 ]] || echo "-$arch")/Avazal.app"
done

aws s3 cp "$out" "s3://$bucket/mac/" --recursive --exclude "*" \
  --include "Avazal-$version-*.zip" --include "Avazal-$version-*.zip.blockmap" \
  --include "Avazal-$version-*.dmg" --include "Avazal-$version-*.dmg.blockmap" \
  --cache-control "$immutable"
for arch in arm64 x64; do
  aws s3 cp "$out/Avazal-$version-$arch-mac.dmg" "s3://$bucket/mac/Avazal-$arch.dmg" \
    --cache-control "$fresh" \
    --content-disposition "attachment; filename=\"Avazal-$version-$arch.dmg\""
done
printf '{"version":"%s","publishedAt":"%s"}\n' "$version" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" |
  aws s3 cp - "s3://$bucket/mac/release.json" --cache-control "$fresh" --content-type application/json
aws s3 cp "$out/latest-mac.yml" "s3://$bucket/mac/latest-mac.yml" --cache-control "$fresh"
aws cloudfront create-invalidation --distribution-id "$distribution" \
  --paths /mac/latest-mac.yml /mac/release.json "/mac/Avazal-*.dmg" >/dev/null
echo "Published Avazal $version to $feed"
