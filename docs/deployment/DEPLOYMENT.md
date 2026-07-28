# Deployment, Backup, and Rollback

Last verified: 2026-07-23, native GitHub Contents API publish (n8n takeout) deployment
(source `2adda13a35ddf8a8c33afd2b7c534304837190ac`).

This is the single reference for how Paralife AI is built, shipped, backed up, and rolled back in
production. Real, environment-specific values (deployed commit, exact host paths, backup
checksums, rollback tags) are kept in a private operations log outside this repository — this
document only states the generic, reusable shape of the process.

## Standard deployment method: image-based, not build-on-VPS

**The VPS never builds the image.** All builds happen on a dev machine (e.g. WSL2), the built
image is transferred as a file, and the VPS only loads and runs it.

Why not build directly on the server:
- The target VPS doesn't have comfortable spare resources to build an image alongside whatever
  else is running on it.
- Inconsistent build environments across machines can produce an image different from the one
  that was actually tested.
- Production should only run a verified image, not double as a build/compile host.

This document is the standard for both:
- **Fresh install** — a VPS with no prior Paralife AI instance.
- **Routine update** — an existing production instance getting a new commit.

## Two ways to transfer the built image

Both still follow "the VPS never builds" — only the transfer mechanism differs:

1. **Docker Hub push/pull (recommended, `scripts/`)** — the dev machine pushes the built image to a
   Docker Hub repo; the VPS `docker pull`s it directly. No file to `scp`, no manual checksum step
   (the registry's own content-addressable pull already guarantees integrity). See
   `scripts/build_and_push.sh` (dev machine) and `scripts/deploy.sh` + `scripts/backup.sh` (VPS) —
   Part A′/B′ below.
2. **`docker save` + `scp` + `docker load` (fallback)** — Part A/B further down, no registry
   involved. Use this if Docker Hub is unreachable from either machine (this has happened before —
   `auth.docker.io` TLS handshake timeouts from this dev machine's network — in which case retry
   with `docker build --pull=false` to reuse locally-cached base layers, or fall back to this path
   entirely).

### Image tagging convention

Each build is tagged **both** with a version (`vX.Y.Z`, bumped per release — the Owner decides
when to bump) **and** the short git commit SHA, and pushed as both. On the VPS, whichever tag was
just deployed is also retagged locally as `paralife-ai:production` — that floating alias is what
`compose.yaml` actually references, so `compose.yaml` never needs to change between releases. Prior
versions stay pullable/tagged for rollback; don't delete old version tags casually.

## Part A′ — Build, verify, and push (dev machine, fast path)

```bash
docker login                      # once per machine; never scripted, never share the token/password
DOCKERHUB_USER=<your-dockerhub-username> scripts/build_and_push.sh v1.0.0
```

This builds from a clean checkout (refuses to run with uncommitted tracked changes), verifies
package versions, smoke-tests on a disposable container/port, and only pushes
`docker.io/<user>/paralife-ai:v1.0.0` (+ the short-SHA tag) if the smoke test's health check
returns 200.

## Part B′ — Pull and deploy (VPS, fast path)

```bash
cd ~/app/paralife-ai
DOCKERHUB_USER=<your-dockerhub-username> \
PERMANENT_BACKUP_DIR=<your-permanent-backup-path> \
scripts/deploy.sh v1.0.0
```

This backs up first (`scripts/backup.sh` — online SQLite backup, integrity check, uploads copy,
checksum), tags the currently-running image for rollback, pulls and retags the new version as
`paralife-ai:production`, then recreates via `docker compose up -d` and checks `/health`. It does
**not** touch `.env.production` — if the release adds a new required env var, edit that file
yourself first (same rule as the manual path: `nano`, never a shell one-liner, so secrets never hit
`~/.bash_history`).

`scripts/backup.sh` can also be run standalone at any time for a routine backup, independent of a
deploy:

```bash
PERMANENT_BACKUP_DIR=<your-permanent-backup-path> scripts/backup.sh
```

---

The rest of this document (Part A/B below) is the original `docker save`/`scp`/`docker load` path —
keep it as the documented fallback even once the Docker Hub path is the default, since it has no
external dependency beyond SSH access to the VPS.

## Current production facts (shape, not real values)

- Compose project/service: `app` (container name `paralife-ai`, image tag `paralife-ai:production`).
- The operational deploy directory on the VPS contains only `compose.yaml` and `.env.production`,
  **not** a full repo checkout. This is an untracked, operational Compose file that already joins
  the `proxy-net` Docker network (see below) — do not confuse it with the tracked
  `backend/compose.yaml` in the repo, which intentionally does not join `proxy-net`.
- Public routing: a separate reverse-proxy container joins the same Docker network `proxy-net` as
  `paralife-ai` and routes the public domain to it. A fresh install must replicate that network
  join and preserve whatever aliases the reverse proxy expects — the generic `backend/compose.yaml`
  from the repo does not do this as-is.
- Database: SQLite at `/app/data/paralife-ai.db` inside the container, backed by named volume
  `paralife-ai_paralife_ai_data`. Uploads at `/app/data/uploads`, volume
  `paralife-ai_paralife_ai_uploads`.
- Backup mount: `/app/backups` inside the container is bind-mounted to a host path controlled by
  `BACKUP_EXPORT_DIR` in `.env.production` — the exact host path is deployment-specific, and **this
  host directory is not created automatically with correct ownership** (must be owned by uid
  `10001`, the container's non-root user, or online backups fail with "unable to open database
  file").
- Permanent (long-term) backup archive lives at a separate, fixed host path outside the deployment
  directory and outside `BACKUP_EXPORT_DIR` (which is just the online-backup staging mount) —
  record the exact path in the private operations log.
- `backend/Dockerfile` builds the React SPA with Node and copies it into a non-root Python runtime.
  `backend/compose.yaml` (the tracked, generic version) defines the app, local-only port binding,
  named data/upload volumes, backup bind mount, healthcheck, restart policy, and bounded JSON logs.

The repository may be newer than the deployed source. Any deployment must be explicitly authorized
by the Owner and follow the process below.

## Part A — Build & package (dev machine, every deploy)

Run this whether it's a fresh install or a routine update — the artifact produced is identical in
shape either way.

```bash
# 1. Clean checkout at the exact commit to ship (not a floating branch)
cd <path-to-repo>
git status                      # must be clean
git checkout <commit-sha>

# 2. Build from the repo root (Dockerfile COPYs both web/ and backend/, so the
#    build context must be the repo root, not backend/)
docker build -f backend/Dockerfile -t paralife-ai:<short-sha> .

# 3. Back to your working branch
git checkout main

# 4. Verify the image
docker images --no-trunc paralife-ai:<short-sha>
docker run --rm paralife-ai:<short-sha> python -c "import fastapi, sqlalchemy, httpx; print(fastapi.__version__, sqlalchemy.__version__, httpx.__version__)"

# 5. Smoke test with a disposable secret before shipping it anywhere
docker run --rm -d --name paralife-smoke \
  -e APP_SECRET_KEY='disposable-smoke-test-secret-key-12345678' \
  -e APP_HOSTS='localhost,127.0.0.1' \
  -p 18380:8000 paralife-ai:<short-sha>
sleep 4
curl -sS -o /dev/null -w 'health status: %{http_code}\n' http://127.0.0.1:18380/health
docker logs paralife-smoke --tail 20
docker stop paralife-smoke

# 6. Package + checksum
docker save paralife-ai:<short-sha> | gzip > paralife-ai-<short-sha>.tar.gz
sha256sum paralife-ai-<short-sha>.tar.gz
```

Hand off `paralife-ai-<short-sha>.tar.gz` and its checksum to whoever has VPS access. Confirm the
VPS architecture matches (`uname -m` on the VPS should read `x86_64` to match a typical dev-machine
build).

## Part B — VPS side

### B1. Fresh install (no prior instance)

```bash
mkdir -p ~/app/paralife-ai
cd ~/app/paralife-ai
# Transfer paralife-ai-<short-sha>.tar.gz + checksum here, then:
sha256sum paralife-ai-<short-sha>.tar.gz   # must match the dev-machine checksum
gunzip -c paralife-ai-<short-sha>.tar.gz | docker load
docker tag paralife-ai:<short-sha> paralife-ai:production

# Bring the operational compose.yaml + .env.production into this directory.
# compose.yaml here must join proxy-net (see "Current production facts" above) —
# do not use the tracked backend/compose.yaml unmodified; it deliberately omits
# proxy-net for the generic/local-dev case.
cp .env.production.example .env.production
# edit .env.production: APP_SECRET_KEY (real random 32+ chars), APP_HOSTS, GITHUB_TOKEN
# (fine-grained PAT, Contents read/write on GITHUB_PAGES_REPO only), and every other
# placeholder — do not leave any `replace-with-...` value in place.
chmod 600 .env.production

docker compose -f compose.yaml config      # must render cleanly, confirm proxy-net + aliases
docker compose -f compose.yaml up -d
docker compose -f compose.yaml ps
curl -fsS http://127.0.0.1:8380/health

docker compose -f compose.yaml exec app python -m app.cli create-admin --username <name>
```

Then run the full post-deploy verification checklist below.

### B2. Routine update (existing instance already running)

This is the path used for the `2adda13` (native GitHub Contents API publish / n8n takeout) deploy —
treat it as the reference execution.

1. **Backup first.** Ensure `BACKUP_EXPORT_DIR`'s host path exists and is owned by the container's
   non-root UID (`10001`) before running the online backup — this is not automatic:
   ```bash
   docker inspect paralife-ai --format '{{ range .Mounts }}{{ .Source }} -> {{ .Destination }}{{ "\n" }}{{ end }}'
   # confirm the host path bound to /app/backups; create + chown it if missing:
   sudo mkdir -p <path-from-above>
   sudo chown -R 10001:10001 <path-from-above>
   ```
   Then run the online backup **from inside the container** (container-internal paths only —
   `/app/data/...` and `/app/backups/...`, never the host's `/var/lib/docker/volumes/...` path,
   which is not visible inside the container):
   ```bash
   STAMP=$(date +%Y%m%d-%H%M%S)
   docker exec paralife-ai python -c "
   import sqlite3
   src = sqlite3.connect('/app/data/paralife-ai.db')
   dst = sqlite3.connect('/app/backups/${STAMP}.sqlite3')
   src.backup(dst)
   "
   docker cp paralife-ai:/app/backups/${STAMP}.sqlite3 <permanent-backup-dir>/${STAMP}.sqlite3
   docker exec paralife-ai python -c "
   import sqlite3
   con = sqlite3.connect('/app/backups/${STAMP}.sqlite3')
   print(con.execute('PRAGMA integrity_check').fetchone())
   print(con.execute('PRAGMA foreign_key_check').fetchall())
   "
   docker cp paralife-ai:/app/data/uploads <permanent-backup-dir>/${STAMP}-uploads
   sha256sum <permanent-backup-dir>/${STAMP}.sqlite3 | tee <permanent-backup-dir>/${STAMP}-checksum.txt
   ```
   `integrity_check` must return `('ok',)`. A non-empty `foreign_key_check` result is a
   **pre-existing data issue to note and investigate separately** — it does not by itself block a
   code-only deploy with no schema change, but never proceed past this step without recording what
   it found.

2. **Tag the currently-running image for rollback**, before loading the new one:
   ```bash
   docker images paralife-ai   # confirm current paralife-ai:production image ID
   docker tag paralife-ai:production paralife-ai:rollback-pre-<new-short-sha>-${STAMP}
   ```

3. **Transfer, load, and retag:**
   ```bash
   scp paralife-ai-<new-short-sha>.tar.gz <user>@<vps-host>:~/app/paralife-ai/
   # on the VPS:
   sha256sum paralife-ai-<new-short-sha>.tar.gz   # must match dev-machine checksum
   gunzip -c paralife-ai-<new-short-sha>.tar.gz | docker load
   docker images --no-trunc paralife-ai:<new-short-sha>   # image ID must match dev-machine build exactly
   docker tag paralife-ai:<new-short-sha> paralife-ai:production
   ```

4. **Add/update env vars for this release**, if the commit introduces new config (e.g. the
   `2adda13` release added `GITHUB_TOKEN`, `GITHUB_PAGES_REPO`, `GITHUB_PAGES_BRANCH`,
   `BLOG_PUBLISH_UTC_OFFSET`). Edit `.env.production` directly with an editor (`nano`), never via a
   shell one-liner that could land in `~/.bash_history` — real secrets must never appear in a
   command that gets logged. `chmod 600` afterward if not already.

5. **Recreate:**
   ```bash
   cd ~/app/paralife-ai
   docker compose -f compose.yaml config > /tmp/compose-check.yaml 2>&1 && echo "config OK" || cat /tmp/compose-check.yaml
   docker compose -f compose.yaml up -d
   docker compose -f compose.yaml ps
   curl -fsS http://127.0.0.1:8380/health
   docker logs paralife-ai --tail 50
   ```

6. **Record the release** in the private operations log — new deployed commit, image ID, backup
   file, checksum, and rollback tag name — so the next deploy has an accurate baseline instead of
   stale info.

## Readiness gates (both fresh install and routine update)

Architecture already in place that this process relies on:
- Multi-stage React/Vite + non-root FastAPI image.
- SQLite and uploads on persistent named volumes.
- Online backup support and host backup mount.
- Health checks database and generated SPA presence.
- OpenAPI disabled, trusted hosts, session/CSRF, security headers, production HSTS.
- Generic Compose separated from the production-only `proxy-net` network join.
- Logs bounded by Docker rotation settings.

Gates to satisfy before recreating the container:
- Exact clean source and reviewed diff.
- Verified permanent database/upload backup plus rollback image.
- Migration review on a database copy, if the release changes schema.
- Backend tests, compile, `pip check`, `pip-audit`.
- Frontend clean install, lint, typecheck, tests, build, `npm audit`.
- Compose render and isolated container verification.
- Owner authorization to touch production.

Post-deploy verification:
- `curl -fsS http://127.0.0.1:8380/health` locally on the VPS, and the equivalent public health
  check over the public domain.
- `GET /notes` and `/notes/{slug}` still return `410`.
- Login works; spot-check data counts match pre-deploy expectations (for a routine update with no
  schema change, they should be identical).
- Any feature the release actually changed — exercised end-to-end, not just health-checked. (For
  the `2adda13` release: publish a test Note to Blog, confirm the file lands in the target GitHub
  Pages repo and the site updates via that repo's own GitHub Actions; then unpublish and confirm
  the file is removed.)
- Application logs show no unexpected errors on startup or during the feature test above.

Known boundary: the application is single-owner/shared-data, not multi-tenant.

## Backup and restore

Production backups belong permanently under a fixed, non-disposable directory outside any
deployment checkout (the exact path is recorded in the private operations log, not here). Back up
SQLite with its online backup API so a consistent snapshot is produced while the application is
running; copy uploads and record hashes/metadata in the same dated backup set.

**Backup principles:**
1. Confirm the exact source/container/database being protected.
2. Use `sqlite3.Connection.backup()` against `/app/data/paralife-ai.db` to a mounted
   `/app/backups/<stamp>/paralife-ai.sqlite3`.
3. Run `PRAGMA integrity_check` and `PRAGMA foreign_key_check` against the backup.
4. Copy `/app/data/uploads` without following unexpected paths.
5. Record SHA-256, timestamp, source commit/image, database counts, and operator.
6. Verify the backup exists outside the container before replacement.

The application `/api/backup/full` endpoint also uses SQLite online backup and includes uploads,
but a downloaded archive is not a production recovery plan until it is stored and verified
independently.

**Restore gate** — restore is destructive and is appropriate only for confirmed corruption/data
loss or an approved rollback requiring a matching schema snapshot:
1. Stop writes.
2. Preserve the current database, WAL/SHM, uploads, source commit, and image before changing
   anything.
3. Verify the chosen backup hash and integrity in a disposable environment.
4. Confirm schema/source compatibility.
5. Restore database and uploads atomically, correct ownership for UID `10001`, then start the app.
6. Verify health, foreign keys, representative records, counts, and at least one attachment
   preview/download.

Never remove named volumes to perform a restore. In particular, do not run
`docker compose down -v`. Never overwrite production with a local or test database.

## Rollback

Rollback is an operational incident action, not a normal repository checkout command. The current
production rollback image tag and its matching pre-deployment database backup are recorded in the
private operations log kept outside this repository.

**Decision order:**
1. Diagnose whether the problem is code/image, configuration/routing, or data.
2. Preserve current logs, image, source, database, WAL/SHM, and uploads.
3. For a code-only failure with compatible schema, restore the retained image/config (the
   `paralife-ai:rollback-pre-*` tag from Part B2 step 2) and recreate the service.
4. Restore a database only for confirmed data/schema need and only from a verified matching
   backup.
5. Verify local/public health, authentication, data counts, attachments, static assets, and logs.

Do not use `git checkout HEAD~1`, delete volumes, or assume an older image can read a newer schema
— only relevant if a release actually changes the schema, which the backup step's
`foreign_key_check` is designed to catch before you proceed. Cloudflare, DNS, and external
publications (the native GitHub Contents API publish target) require separate assessment.

Never commit `.env.production`, database/backup files, credentials, or real tokens/webhook URLs.
Never run `docker compose down -v` against valued data.
