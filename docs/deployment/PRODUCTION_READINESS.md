# Production Readiness

Last updated: 2026-06-30

## Status

M21.4 prepares a Docker production package. It does not perform production deployment.

## Selected Architecture

Single container:

- React/Vite build stage.
- FastAPI runtime serving `/app`.
- SQLite in `/app/data/paralife-ai.db`.
- Uploads in `/app/data/uploads`.
- Named Docker volumes for data and uploads.
- Optional host-mounted backup export directory.

## Readiness Checklist

- Dockerfile uses `backend/`, not `source/`.
- Vite dev server is not used in production.
- Runtime image installs only `backend/requirements.txt`.
- `.env`, databases, uploads, backups, scratch, and production exports are excluded from Docker context.
- Non-root runtime user: UID `10001`.
- Logs go to stdout/stderr through Uvicorn and Docker logging.
- `/health` verifies process, DB query, and static SPA build.
- OpenAPI and ReDoc are disabled in the app.
- SQLite WAL is enabled with WAL/SHM in the same persistent data directory.
- Startup bootstrap is idempotent and only inserts default rows when tables are empty.

## Manual Deployment Blockers

- Real `.env.production` must be created on the host.
- Reverse proxy/TLS is intentionally outside this milestone.
- Production backup and restore must be rehearsed with disposable data before first deployment.
- Login/session must be verified through the final proxy origin before public exposure.

## Security Notes

- Required `APP_SECRET_KEY` fails fast if missing or shorter than 32 characters.
- Optional `ENCRYPTION_KEY` fails fast if provided and shorter than 32 characters.
- If `ENCRYPTION_KEY` is blank, encrypted settings remain compatible with the existing `APP_SECRET_KEY` behavior.
- `COOKIE_SECURE=true` is expected behind HTTPS.
- `COOKIE_SAMESITE` is configurable and defaults to `lax`.
- Trusted hosts come from `APP_HOSTS`.
- CORS is not enabled because the production package serves API and SPA from the same origin.
