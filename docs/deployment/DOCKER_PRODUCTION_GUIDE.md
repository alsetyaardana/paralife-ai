# Docker Production Guide

Last updated: 2026-06-30

## Architecture

Paralife uses one production application container.

- `backend/Dockerfile` builds the React/Vite SPA in a Node build stage.
- The Python runtime stage copies `backend/app/` and the built SPA into `/app/app/static/web-app/`.
- FastAPI serves `/app` and `/app/*`; static assets are served under `/static/web-app/`.
- SQLite lives at `/app/data/paralife-ai.db`.
- Uploads live at `/app/data/uploads`.
- Compose uses named Docker volumes for database and uploads, plus an optional host backup mount.

No PostgreSQL, Redis, workers, Kubernetes, reverse proxy, or Vite dev server are part of this package.

## Files

- Compose file: `backend/compose.yaml`
- Production env template: `.env.production.example`
- Runtime env file: `.env.production` (host only, never committed)
- Docker context: repository root
- Dockerfile: `backend/Dockerfile`

## First Setup

```bash
cp .env.production.example .env.production
# edit .env.production and set real APP_SECRET_KEY, host, URL, and provider/webhook values
docker compose -f backend/compose.yaml config
docker compose -f backend/compose.yaml build
docker compose -f backend/compose.yaml up -d
docker compose -f backend/compose.yaml ps
curl -fsS http://127.0.0.1:8380/health
```

Create the first admin after startup:

```bash
docker compose -f backend/compose.yaml exec app python -m app.cli create-admin --username alindra
```

## Operations

Build:

```bash
docker compose -f backend/compose.yaml build
```

Start:

```bash
docker compose -f backend/compose.yaml up -d
```

Stop:

```bash
docker compose -f backend/compose.yaml down
```

Restart:

```bash
docker compose -f backend/compose.yaml restart app
```

Logs:

```bash
docker compose -f backend/compose.yaml logs --tail=200 -f app
```

Status:

```bash
docker compose -f backend/compose.yaml ps
```

Healthcheck:

```bash
curl -fsS http://127.0.0.1:8380/health
```

## Volumes

Named volumes are the default because they avoid accidental host path mismatches and keep SQLite WAL/SHM files beside the database.

- `paralife_ai_data`: `/app/data`
- `paralife_ai_uploads`: `/app/data/uploads`
- `BACKUP_EXPORT_DIR`: optional host bind mount at `/app/backups`

The app runs as UID `10001`. If host bind mounts are used for data or uploads, make them writable by UID `10001`.

## Disposable Test

Use only disposable volumes:

```bash
docker compose -f backend/compose.yaml -p paralife_disposable --env-file .env.production up -d --build
curl -fsS http://127.0.0.1:8380/health
docker compose -f backend/compose.yaml -p paralife_disposable restart app
docker compose -f backend/compose.yaml -p paralife_disposable up -d --force-recreate app
docker compose -f backend/compose.yaml -p paralife_disposable down -v
```

Do not mount the only production database during disposable testing.

## Upgrade

```bash
git pull --ff-only origin main
docker compose -f backend/compose.yaml config
docker compose -f backend/compose.yaml build
docker compose -f backend/compose.yaml up -d
curl -fsS http://127.0.0.1:8380/health
```

Run backup before upgrade and keep the previous image tag or commit available for rollback.
