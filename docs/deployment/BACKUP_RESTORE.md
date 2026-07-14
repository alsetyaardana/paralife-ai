# Backup and Restore

Last verified: 2026-07-14.

Production backups belong permanently under `/home/al/Workspace/backup/paralife-ai`, not inside a disposable deployment checkout. Back up SQLite with its online backup API so a consistent snapshot is produced while the application is running; copy uploads and record hashes/metadata in the same dated backup set.

## Backup principles

1. Confirm the exact source/container/database being protected.
2. Use `sqlite3.Connection.backup()` against `/app/data/paralife-ai.db` to a mounted `/app/backups/<stamp>/paralife-ai.sqlite3`.
3. Run `PRAGMA integrity_check` and `PRAGMA foreign_key_check` against the backup.
4. Copy `/app/data/uploads` without following unexpected paths.
5. Record SHA-256, timestamp, source commit/image, database counts, and operator.
6. Verify the backup exists outside the container before replacement.

The application `/api/backup/full` endpoint also uses SQLite online backup and includes uploads, but a downloaded archive is not a production recovery plan until it is stored and verified independently.

## Restore gate

Restore is destructive and is appropriate only for confirmed corruption/data loss or an approved rollback requiring a matching schema snapshot.

1. Stop writes.
2. Preserve the current database, WAL/SHM, uploads, source commit, and image before changing anything.
3. Verify the chosen backup hash and integrity in a disposable environment.
4. Confirm schema/source compatibility.
5. Restore database and uploads atomically, correct ownership for UID `10001`, then start the app.
6. Verify health, foreign keys, representative records, counts, and at least one attachment preview/download.

Never remove named volumes to perform a restore. In particular, do not run `docker compose down -v`. Never overwrite production with a local or test database.
