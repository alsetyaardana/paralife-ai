# Rollback

Last verified: 2026-07-14.

Rollback is an operational incident action, not a normal repository checkout command. The current production rollback image is `paralife-ai:rollback-pre-491728e-20260714-174116`; the matching pre-deployment database backup is documented in [BACKUP_RESTORE.md](BACKUP_RESTORE.md) and [DOCKER_PRODUCTION_GUIDE.md](DOCKER_PRODUCTION_GUIDE.md).

## Decision order

1. Diagnose whether the problem is code/image, configuration/routing, or data.
2. Preserve current logs, image, source, database, WAL/SHM, and uploads.
3. For a code-only failure with compatible schema, restore the retained image/config and recreate the service.
4. Restore a database only for confirmed data/schema need and only from a verified matching backup.
5. Verify local/public health, authentication, data counts, attachments, static assets, and logs.

Do not use `git checkout HEAD~1`, delete volumes, or assume an older image can read a newer schema. Cloudflare, DNS, n8n state, and external publications require separate assessment.
