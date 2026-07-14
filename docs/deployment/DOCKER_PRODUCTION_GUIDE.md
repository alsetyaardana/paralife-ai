# Docker Production Guide

Last verified: 2026-07-14.

## Current production facts

- URL: `https://hub.alindra.my.id`.
- Deployed source: `491728e3c2953b4c15e63ee642a51ab7ca2775b3`.
- Clean deployment source: `/home/al/Workspace/deployments/paralife-ai/491728e`.
- Compose project/service: `backend/app`.
- Container database: `/app/data/paralife-ai.db`.
- Permanent backup directory: `/home/al/Workspace/backup/paralife-ai`.
- External production network: `proxy-net`; aliases `paralife-ai` and `app` must be preserved.

The repository may be newer than the deployed source. The final repository audit did not deploy, rebuild, restart, or change production.

## Generic tracked architecture

`backend/Dockerfile` builds the React SPA with Node and copies it into a non-root Python runtime. `backend/compose.yaml` defines the app, local-only port binding, named data/upload volumes, backup bind mount, healthcheck, restart policy, and bounded JSON logs.

The tracked Compose file intentionally does not join `proxy-net`. Production routing is an operational, untracked `compose.production.override.yaml`; it is not generic application source. Never copy the modified Compose file from the old dirty production checkout into Git.

## First setup or isolated environment

```bash
cp .env.production.example .env.production
# replace APP_SECRET_KEY and review every host/path setting
docker compose -f backend/compose.yaml config
docker compose -f backend/compose.yaml build
docker compose -f backend/compose.yaml up -d
docker compose -f backend/compose.yaml ps
curl -fsS http://127.0.0.1:8380/health
docker compose -f backend/compose.yaml exec app python -m app.cli create-admin --username <name>
```

For an isolated test use a unique project name, unused local port, disposable volumes/backup directory, and a non-production environment file. Do not connect it to `proxy-net` and do not use production project name `backend`.

## Production replacement gate

Before any future deployment:

1. Use a clean exact source checkout; never deploy from `/home/al/Workspace/paralife-ai` while it remains dirty.
2. Create and integrity-check an online SQLite backup in the permanent backup directory, preserve uploads, and record hashes.
3. Tag the current Docker image with a rollback image name.
4. Render Compose and the production-only override; confirm aliases and `proxy-net`.
5. Run the complete backend/frontend/dependency gates.
6. Build/recreate only with explicit owner deployment authorization.
7. Verify health, authentication, data counts, attachments, 410 Notes routes, JSON API 404, static assets, logs, and public routing.

Never commit `.env.production`, database/backup files, credentials, or real webhook URLs. Never run `docker compose down -v` against valued data.

The verified pre-deployment backup for the current production source is `paralife-predeploy-491728e-20260714-174116.sqlite3` with SHA-256 `51d672efd319233dc20537d8bded294684915e345d34bd78b4e06b30eb6b7739`. The verified rollback image is `paralife-ai:rollback-pre-491728e-20260714-174116`.
