# Production Readiness

Last verified: 2026-07-14 final repository inspection.

Production is healthy on source `491728e3c2953b4c15e63ee642a51ab7ca2775b3`. Repository main after the final audit is newer and requires a separately authorized deployment; no deployment occurred during the audit.

## Architecture readiness

- Multi-stage React/Vite + non-root FastAPI image.
- SQLite and uploads on persistent named volumes.
- Online backup support and host backup mount.
- Health checks database and generated SPA presence.
- OpenAPI disabled, trusted hosts, session/CSRF, security headers, production HSTS.
- Generic Compose separated from production-only `proxy-net` override.
- Logs bounded by Docker rotation settings.

## Required future deployment gates

- Exact clean source and reviewed diff.
- Verified permanent database/upload backup plus rollback image.
- Migration review on a database copy.
- Backend tests, compile, pip check, pip-audit.
- Frontend clean install, lint, typecheck, tests, build, npm runtime audit.
- Compose render and isolated container verification.
- Owner authorization to touch production.
- Post-deploy health, routing, auth, data, attachments, Notes 410, API JSON 404, and logs.

Known boundary: the application is single-owner/shared-data, not multi-tenant.
