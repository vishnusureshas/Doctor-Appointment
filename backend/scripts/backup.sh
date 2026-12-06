#!/usr/bin/env bash
set -euo pipefail

# Postgres backup (guide §52.1): custom-format pg_dump with local retention.
# Usage: DATABASE_URL=postgresql://... ./scripts/backup.sh
# Restore drill: pg_restore --clean --if-exists -d <target_db> <file.dump>
# WAL archiving / PITR for the real RPO target is configured at the DB server
# level, not here (§52.1).

: "${DATABASE_URL:?DATABASE_URL must be set}"

# Sanitize the URL: env files may wrap it in quotes, and Prisma driver
# options (schema, connection_limit, pool_timeout) are NOT valid libpq
# parameters — pg_dump rejects them outright.
PG_URL="$(
  printf '%s' "$DATABASE_URL" \
    | sed -e 's/^"//' -e 's/"$//' \
    | sed -E 's/[?&](schema|connection_limit|pool_timeout)=[^&]*//g; s/[?&]+$//'
)"

BACKUP_DIR="${BACKUP_DIR:-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/doctor_appt_$(date -u +%Y%m%dT%H%M%SZ).dump"

pg_dump "$PG_URL" --format=custom --file="$FILE"
echo "Backup written: $FILE"

# Keep the last RETENTION_DAYS days of backups.
find "$BACKUP_DIR" -name 'doctor_appt_*.dump' -mtime "+$RETENTION_DAYS" -delete