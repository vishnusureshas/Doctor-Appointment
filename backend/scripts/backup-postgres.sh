#!/usr/bin/env sh
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"
backup_dir="${BACKUP_DIR:-./backups/postgres}"
retention_days="${BACKUP_RETENTION_DAYS:-30}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$backup_dir/doctor_appt_$timestamp.dump"

mkdir -p "$backup_dir"
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --file="$file"

if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  gpg --batch --yes --encrypt --recipient "$BACKUP_GPG_RECIPIENT" --output "$file.gpg" "$file"
  rm -f "$file"
  file="$file.gpg"
fi

find "$backup_dir" -type f \( -name '*.dump' -o -name '*.dump.gpg' \) \
  -mtime +"$retention_days" -delete

echo "PostgreSQL backup written to $file"
