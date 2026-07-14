# Paralife Backend

The backend is the shared FastAPI/SQLAlchemy/SQLite domain service for Web and Android. It serves JSON APIs, the built React SPA, authenticated files, and internal operational exports.

Use the repository [README](../README.md) for setup and verification. Current implementation details are in [Web Architecture](../docs/web/WEB_ARCHITECTURE.md) and [Repository Structure](../docs/repository/REPOSITORY_STRUCTURE.md).

Important boundaries:

- Run from `backend/` so `.env` resolves correctly.
- Copy `.env.example` to `.env` only for local development; never commit it.
- Build `web/` before expecting `/health` or `/login` to return 200 from a clean checkout.
- Public Notes and `/media/*` do not exist. `/notes` routes intentionally return 410.
- Attachments are available only through authenticated `/api/attachments/*` routes.
- n8n/provider configuration is managed through authenticated Settings and stored encrypted in SQLite; it is not sourced from webhook environment variables.
- The data model is single-owner/shared-data, not multi-tenant.

Application entry point: `app.main:app`. Admin CLI:

```bash
python -m app.cli create-admin --username <name>
python -m app.cli reset-password --username <name>
python -m app.cli list-users
```
