#!/usr/bin/env bash
set -euo pipefail

identity="${1:-Avazal Local Development}"
export_dir="${AVAZAL_SIGNING_EXPORT:-}"
if security find-identity -v -p codesigning | grep -Fq "\"$identity\""; then
  echo "$identity is ready"
  exit 0
fi
if security find-certificate -c "$identity" >/dev/null 2>&1; then
  echo "Existing $identity certificate needs repair in Keychain Access; refusing to replace its key." >&2
  exit 1
fi
keychain=$(security default-keychain | tr -d '"' | xargs)
work=$(mktemp -d)
chmod 700 "$work"
trap 'rm -rf "$work"' EXIT
openssl req -x509 -newkey rsa:3072 -noenc -days 3650 \
  -subj "/CN=$identity/" \
  -addext 'basicConstraints=critical,CA:TRUE' \
  -addext 'keyUsage=critical,digitalSignature,keyCertSign' \
  -addext 'extendedKeyUsage=codeSigning' \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
openssl rand -base64 32 > "$work/password"
openssl pkcs12 -export -legacy -inkey "$work/key.pem" -in "$work/cert.pem" \
  -out "$work/identity.p12" -passout "file:$work/password"
security import "$work/identity.p12" -k "$keychain" \
  -P "$(cat "$work/password")" -T /usr/bin/codesign
security add-trusted-cert -r trustRoot -p codeSign -k "$keychain" "$work/cert.pem"
if [[ -n "$export_dir" ]]; then
  install -d -m 700 "$export_dir"
  install -m 600 "$work/identity.p12" "$work/password" "$work/cert.pem" "$export_dir/"
fi
security find-identity -v -p codesigning
