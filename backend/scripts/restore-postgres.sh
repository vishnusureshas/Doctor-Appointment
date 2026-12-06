#!/usr/bin/env sh
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${1:?Usage: restore-postgres.sh <backup.dump|backup.dump.gpg>}"

source_file="$1"
temp_file=""

case "$source_file" in
  *.gpg)
    temp_file="$(mktemp)"
    gpg --batch --yes --decrypt --output "$temp_file" "$source_file"
    source_file="$temp_file"
    ;;
esac

cleanup() {
  if [ -n "$temp_file" ]; then
    rm -f "$temp_file"
  fi
}
trap cleanup EXIT

pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname "$DATABASE_URL" "$source_file"

echo "PostgreSQL restore completed from $1"
