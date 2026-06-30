# Paralife AI

Personal OS command center and second brain system for time management, tasks, routines, notes, work assets, AI assistance, and finance.

## Architecture

- Backend: FastAPI, SQLAlchemy, SQLite
- Web: React 18, Vite 5, TypeScript
- Android: Kotlin, Jetpack Compose
- Deployment: Docker Compose, single application container
- Agent rules: `.agents/`

The unified repository layout is documented in `docs/repository/REPOSITORY_STRUCTURE.md`.

## Docker Production Setup

1. Install Docker and Docker Compose.
2. Clone the repository:

```bash
git clone https://github.com/alsetyaardana/paralife-ai.git
cd paralife-ai
```

3. Create host-only production configuration:

```bash
cp .env.production.example .env.production
# edit .env.production; set APP_SECRET_KEY and production host values
```

4. Validate, build, and start:

```bash
docker compose -f backend/compose.yaml config
docker compose -f backend/compose.yaml build
docker compose -f backend/compose.yaml up -d
curl -fsS http://127.0.0.1:8380/health
```

5. Create the first admin:

```bash
docker compose -f backend/compose.yaml exec app python -m app.cli create-admin --username alindra
```

## Operations Docs

- Docker production: `docs/deployment/DOCKER_PRODUCTION_GUIDE.md`
- Backup and restore: `docs/deployment/BACKUP_RESTORE.md`
- Rollback: `docs/deployment/ROLLBACK.md`
- Readiness checklist: `docs/deployment/PRODUCTION_READINESS.md`

## Security

- Do not commit `.env`, `.env.production`, databases, uploads, backups, or production exports.
- Keep `APP_SECRET_KEY` stable across restarts and upgrades.
- If `ENCRYPTION_KEY` is configured, keep it stable as well.
- Production cookies are expected to use HTTPS with `COOKIE_SECURE=true`.
