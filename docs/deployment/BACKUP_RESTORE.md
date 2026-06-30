# Backup and Restore

Last updated: 2026-06-30

Use this procedure for production and rehearse it with disposable data before trusting it.

## Backup

1. Stop writes by stopping the app:

```bash
docker compose -f backend/compose.yaml stop app
```

2. Run a WAL checkpoint and integrity check:

```bash
docker compose -f backend/compose.yaml run --rm app python - <<'PY'
import sqlite3
db = "/app/data/paralife-ai.db"
conn = sqlite3.connect(db)
print(conn.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchall())
print(conn.execute("PRAGMA integrity_check").fetchone()[0])
print(conn.execute("PRAGMA foreign_key_check").fetchall())
conn.close()
PY
```

3. Copy database and uploads to `/app/backups`:

```bash
docker compose -f backend/compose.yaml run --rm app sh -lc 'stamp=$(date -u +%Y%m%dT%H%M%SZ); mkdir -p /app/backups/$stamp; cp /app/data/paralife-ai.db /app/backups/$stamp/; cp -a /app/data/uploads /app/backups/$stamp/uploads; sha256sum /app/backups/$stamp/paralife-ai.db > /app/backups/$stamp/SHA256SUMS; find /app/backups/$stamp/uploads -type f -exec sha256sum {} \; >> /app/backups/$stamp/SHA256SUMS; printf "created_utc=%s\n" "$stamp" > /app/backups/$stamp/METADATA.txt'
```

4. Restart:

```bash
docker compose -f backend/compose.yaml start app
curl -fsS http://127.0.0.1:8380/health
```

## Restore Drill

Use a disposable project name and disposable backup first.

1. Stop the app:

```bash
docker compose -f backend/compose.yaml stop app
```

2. Preserve the current failed/disposable state:

```bash
docker compose -f backend/compose.yaml run --rm app sh -lc 'stamp=pre-restore-$(date -u +%Y%m%dT%H%M%SZ); mkdir -p /app/backups/$stamp; cp -a /app/data/. /app/backups/$stamp/'
```

3. Restore database and uploads from a chosen backup directory:

```bash
BACKUP_DIR=20260630T000000Z
docker compose -f backend/compose.yaml run --rm app sh -lc "cp /app/backups/$BACKUP_DIR/paralife-ai.db /app/data/paralife-ai.db && rm -rf /app/data/uploads && cp -a /app/backups/$BACKUP_DIR/uploads /app/data/uploads"
```

4. Fix ownership when host bind mounts are used:

```bash
docker compose -f backend/compose.yaml run --rm --user root app chown -R 10001:10001 /app/data
```

5. Verify SQLite:

```bash
docker compose -f backend/compose.yaml run --rm app python - <<'PY'
import sqlite3
conn = sqlite3.connect("/app/data/paralife-ai.db")
print(conn.execute("PRAGMA integrity_check").fetchone()[0])
print(conn.execute("PRAGMA foreign_key_check").fetchall())
conn.close()
PY
```

6. Start and verify records/files in browser or API:

```bash
docker compose -f backend/compose.yaml start app
curl -fsS http://127.0.0.1:8380/health
```

The restore is not accepted until records and at least one uploaded file preview/download are verified.
