#!/usr/bin/env bash
# Online SQLite backup + upload copy for the running paralife-ai container.
# Run on the VPS. Safe to run standalone (routine backup) or via deploy.sh
# (pre-deploy safety backup). See docs/deployment/DEPLOYMENT.md.
#
# Usage: scripts/backup.sh <permanent-backup-dir>
#   or:  PERMANENT_BACKUP_DIR=<path> scripts/backup.sh

set -euo pipefail

PERMANENT_BACKUP_DIR="${1:-${PERMANENT_BACKUP_DIR:?Usage: scripts/backup.sh <permanent-backup-dir>}}"
CONTAINER="${CONTAINER_NAME:-paralife-ai}"
STAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$PERMANENT_BACKUP_DIR"

echo "Backing up ${CONTAINER}'s database (online, consistent snapshot)..."
docker exec "$CONTAINER" python -c "
import sqlite3
src = sqlite3.connect('/app/data/paralife-ai.db')
dst = sqlite3.connect('/app/backups/${STAMP}.sqlite3')
src.backup(dst)
"

docker cp "${CONTAINER}:/app/backups/${STAMP}.sqlite3" "${PERMANENT_BACKUP_DIR}/${STAMP}.sqlite3"

echo "Verifying backup integrity..."
docker exec "$CONTAINER" python -c "
import sqlite3, sys
con = sqlite3.connect('/app/backups/${STAMP}.sqlite3')
result = con.execute('PRAGMA integrity_check').fetchone()
print('integrity_check:', result)
fk = con.execute('PRAGMA foreign_key_check').fetchall()
print('foreign_key_check:', fk if fk else 'clean')
if result != ('ok',):
    print('BACKUP INTEGRITY CHECK FAILED', file=sys.stderr)
    sys.exit(1)
"

echo "Copying uploads..."
docker cp "${CONTAINER}:/app/data/uploads" "${PERMANENT_BACKUP_DIR}/${STAMP}-uploads"

sha256sum "${PERMANENT_BACKUP_DIR}/${STAMP}.sqlite3" | tee "${PERMANENT_BACKUP_DIR}/${STAMP}-checksum.txt"

echo
echo "Backup complete: ${PERMANENT_BACKUP_DIR}/${STAMP}.sqlite3"
echo "Uploads copy:    ${PERMANENT_BACKUP_DIR}/${STAMP}-uploads"
