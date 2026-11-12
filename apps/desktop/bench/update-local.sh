#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../../.."
root=$PWD
out="${AVAZAL_BENCH_OUT:-$root/apps/desktop/bench/results}"
work="$out/sandbox"
if [[ "$(uname -s)" != Darwin ]]; then
  echo "The update-local benchmark packages signed macOS apps; run it on a Mac (node scripts/e2e/mac.ts --command ...)." >&2
  exit 1
fi
rm -rf "$out"
mkdir -p "$work/Applications" "$work/cache"

identity="Avazal Bench $$"
keychain="$work/bench.keychain-db"
password=$(openssl rand -hex 16)
saved_keychains=()
while IFS= read -r line; do
  line="${line#"${line%%[![:space:]]*}"}"
  saved_keychains+=("${line//\"/}")
done < <(security list-keychains -d user)
cleanup() {
  security list-keychains -d user -s "${saved_keychains[@]}" || true
  if [[ -f "$work/cert.pem" ]]; then
    sudo -n security remove-trusted-cert -d "$work/cert.pem" 2>/dev/null || true
  fi
  security delete-keychain "$keychain" 2>/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT
security create-keychain -p "$password" "$keychain"
security set-keychain-settings "$keychain"
security unlock-keychain -p "$password" "$keychain"
security list-keychains -d user -s "$keychain" "${saved_keychains[@]}"
openssl req -x509 -newkey rsa:3072 -nodes -days 1 -subj "/CN=$identity/" \
  -addext 'basicConstraints=critical,CA:TRUE' \
  -addext 'keyUsage=critical,digitalSignature,keyCertSign' \
  -addext 'extendedKeyUsage=codeSigning' \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
openssl pkcs12 -export -legacy -inkey "$work/key.pem" -in "$work/cert.pem" \
  -out "$work/identity.p12" -passout "pass:$password"
security import "$work/identity.p12" -k "$keychain" -P "$password" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain" >/dev/null
sudo -n security add-trusted-cert -d -r trustRoot -p codeSign -k "$keychain" "$work/cert.pem"
security find-identity -v -p codesigning "$keychain" | grep -Fq "\"$identity\""

export CSC_NAME="$identity"
if [[ "${NODE_OPTIONS:-}" != *max-old-space-size* ]]; then
  export NODE_OPTIONS="${NODE_OPTIONS:-} --max-old-space-size=8192"
fi
export AVAZAL_APPLICATIONS_DIR="$work/Applications"
export AVAZAL_CACHE_DIR="$work/cache"
export AVAZAL_API_URL="${AVAZAL_BENCH_API_URL:-http://127.0.0.1:3999}"
export AVAZAL_WEB_URL="${AVAZAL_BENCH_WEB_URL:-http://localhost:3998}"

run() {
  local scenario=$1 started=$SECONDS
  AVAZAL_TRACE="$out/$scenario.json" bash apps/desktop/scripts/update-local.sh >"$out/$scenario.log" 2>&1
  printf '%-10s %4ss\n' "$scenario" "$((SECONDS - started))" | tee -a "$out/summary.txt"
}
launch() {
  local app=$1 executable profile pid marks attempt started
  executable=$(echo "$work/Applications/$app.app/Contents/MacOS/"*)
  profile=$(mktemp -d)
  for attempt in first second; do
    marks="$out/marks-$app-$attempt.json"
    rm -f "$marks"
    started=$(perl -MTime::HiRes=time -e 'printf "%.3f", time')
    AVAZAL_MARKS_FILE="$marks" "$executable" --user-data-dir="$profile" --use-mock-keychain >>"$out/launch-$app.log" 2>&1 &
    pid=$!
    for _ in $(seq 1 300); do
      if grep -q '"shown"' "$marks" 2>/dev/null || ! kill -0 "$pid" 2>/dev/null; then break; fi
      sleep 0.1
    done
    if ! grep -q '"shown"' "$marks" 2>/dev/null; then
      echo "$app never showed a window on its $attempt launch" | tee -a "$out/summary.txt"
      kill "$pid" 2>/dev/null || true
      return 1
    fi
    perl -MTime::HiRes=time -e "printf \"%s %s launch: window shown after %.2fs, marks %s\n\", \$ARGV[0], \$ARGV[1], time - $started, \$ARGV[2]" "$app" "$attempt" "$(cat "$marks")" | tee -a "$out/summary.txt"
    sleep 3
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "$app exited after launch" | tee -a "$out/summary.txt"
      return 1
    fi
    kill "$pid"
    wait "$pid" 2>/dev/null || true
  done
  rm -rf "$profile"
}
tamper() {
  local copy="$work/tampered/$1.app"
  rm -rf "$work/tampered" && mkdir -p "$work/tampered"
  ditto "$work/Applications/$1.app" "$copy"
  printf ' ' >>"$copy/$2"
  if codesign --verify --strict "$copy" 2>/dev/null; then
    echo "FAIL: $1 verified with a modified $2" | tee -a "$out/summary.txt"
    exit 1
  fi
  echo "$1: modified $2 rejected" | tee -a "$out/summary.txt"
}
signatures() {
  for app in "Avazal" "Avazal Dev"; do
    codesign -dvvv --entitlements - --xml "$work/Applications/$app.app" 2>&1 | grep -v '^CDHash\|^Timestamp\|^Signed Time\|^Sealed Resources' >"$out/$1-$app.signature"
    tamper "$app" Contents/Resources/app.asar
    tamper "$app" Contents/Resources/renderer/_shell.html
    codesign -dvvv --entitlements - --xml "$work/cache/build/"*"/shell/$app.app" 2>&1 | grep -v '^CDHash\|^Timestamp\|^Signed Time\|^Sealed Resources' >"$out/$1-$app.shell.signature"
    diff "$out/$1-$app.shell.signature" "$out/$1-$app.signature" | grep -v 'CDHash\|CMSDigest\|^---\|^[0-9]' >>"$out/summary.txt" || true
    launch "$app"
  done
}
edited=(apps/web/src/lib/run-once.ts apps/desktop/src/main/marks.ts)
for file in "${edited[@]}"; do cp "$file" "$work/$(basename "$file").bak"; done
restore() {
  for file in "${edited[@]}"; do cp "$work/$(basename "$file").bak" "$file"; done
}
trap 'restore; cleanup' EXIT
edit() {
  printf '\nexport const benchEdit%s = %s;\n' "$RANDOM" "$RANDOM" >>"$1"
  run "$2"
}

run cold
signatures cold
run noop
edit apps/web/src/lib/run-once.ts web-edit
edit apps/desktop/src/main/marks.ts main-edit
signatures main-edit
restore
run revert
run noop-2
for scenario in cold noop web-edit main-edit revert noop-2; do
  {
    echo "== $scenario"
    sed -n '/^ *[0-9.]*s  /p' "$out/$scenario.log"
  } >>"$out/summary.txt"
done
cat "$out/summary.txt"
