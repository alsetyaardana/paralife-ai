# Agent Handoff

Last updated: 2026-06-30

## Current Milestone

M21.4 Docker Readiness & Production Preparation.

## Current Source State

- Source of truth: `main` at commit `a6453cd` when this milestone started.
- This worktree may show `feature/web-redesign-prep`, but HEAD matched `a6453cd`.
- Do not reintroduce `source/`.
- Do not deploy.
- Do not start M22.

## Docker Architecture

- Single app service in `backend/compose.yaml`.
- Docker context is repository root.
- Dockerfile is `backend/Dockerfile`.
- React/Vite is built in a Node stage.
- FastAPI serves the built SPA under `/app`.
- Runtime database path: `/app/data/paralife-ai.db`.
- Runtime upload path: `/app/data/uploads`.

## Required Validation

Before production deployment:

- `docker compose -f backend/compose.yaml config`
- `docker compose -f backend/compose.yaml build`
- `docker compose -f backend/compose.yaml up -d`
- `curl -fsS http://127.0.0.1:8380/health`
- disposable persistence test
- disposable backup/restore drill
- backend pytest
- frontend typecheck, lint, test, build

## Production Safety

- `.env.production` is host-only and must not be committed.
- Production database, uploads, backups, scratch, and exports must not enter Docker context or git.
- Keep `APP_SECRET_KEY` stable. If `ENCRYPTION_KEY` is set, keep it stable too.
