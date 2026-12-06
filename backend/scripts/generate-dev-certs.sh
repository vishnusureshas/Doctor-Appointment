#!/usr/bin/env sh
set -eu

cert_dir="$(CDPATH= cd -- "$(dirname -- "$0")/../nginx/certs" && pwd)"
mkdir -p "$cert_dir"

if [ -f "$cert_dir/fullchain.pem" ] && [ -f "$cert_dir/privkey.pem" ]; then
  echo "Certificates already exist in $cert_dir"
  exit 0
fi

openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout "$cert_dir/privkey.pem" \
  -out "$cert_dir/fullchain.pem" \
  -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

echo "Generated self-signed development certificates in $cert_dir"
