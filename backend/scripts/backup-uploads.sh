#!/usr/bin/env sh
set -eu

upload_dir="${UPLOAD_DIR:-./uploads}"
backup_dir="${BACKUP_DIR:-./backups/uploads}"
retention_days="${BACKUP_RETENTION_DAYS:-30}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$backup_dir/uploads_$timestamp.tar.gz"

if [ ! -d "$upload_dir" ]; then
  echo "Upload directory not found: $upload_dir"
  exit 1
fi

mkdir -p "$backup_dir"
tar -czf "$file" -C "$upload_dir" .

if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  gpg --batch --yes --encrypt --recipient "$BACKUP_GPG_RECIPIENT" --output "$file.gpg" "$file"
  rm -f "$file"
  file="$file.gpg"
fi

find "$backup_dir" -type f \( -name '*.tar.gz' -o -name '*.tar.gz.gpg' \) \
  -mtime +"$retention_days" -delete

echo "Upload backup written to $file"
