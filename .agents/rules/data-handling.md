## Data Handling

### Protected data

- Never commit credentials, `.env`, databases, WAL/SHM files, uploads, backups, exports, or logs.
- Treat local databases as owner data unless explicitly confirmed disposable. Automated tests must use isolated databases/fixtures.
- Never overwrite production with local/test data or remove valued Docker volumes.
- Before approved migrations/restores/deployments, create and verify an external SQLite online backup plus uploads.

### Valid application data flow

- Web and Android obtain data through authenticated backend APIs.
- Shared business rules and validation belong in the backend/domain layer.
- Test fixtures must be isolated and clearly synthetic; do not hardcode fake production data into active UI paths.

### Secrets and configuration

- Local config: `backend/.env`; production host config: `.env.production`; neither is tracked.
- Templates: `backend/.env.example` for local development and `.env.production.example` for Compose.
- Provider keys/webhook URLs are managed through authenticated Settings and encrypted in SQLite where implemented.
- Never place real credentials or webhook URLs in source, docs, prompts, test output, or client responses.

### Files

Uploads live under `UPLOAD_DIR`; metadata is in `attachments`/`work_assets`. Stored filenames are UUID-derived, size/type/signature are validated, and resolved paths must remain inside the upload root. Public attachment delivery is disabled.
