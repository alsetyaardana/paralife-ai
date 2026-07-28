#!/usr/bin/env bash
# Pull a version tag from Docker Hub, back up first, tag the currently-running
# image for rollback, then recreate the production container. Run on the VPS,
# from the operational deploy directory (the one containing compose.yaml and
# .env.production — see docs/deployment/DEPLOYMENT.md).
#
# Usage: DOCKERHUB_USER=<user> PERMANENT_BACKUP_DIR=<path> scripts/deploy.sh <version>
#
# This does NOT touch .env.production — if the release adds a new required
# env var, edit .env.production yourself before running this.

set -euo pipefail

VERSION="${1:?Usage: scripts/deploy.sh <version, e.g. v1.0.0>}"
DOCKERHUB_USER="${DOCKERHUB_USER:?Set DOCKERHUB_USER, e.g. DOCKERHUB_USER=alsetyaardana}"
PERMANENT_BACKUP_DIR="${PERMANENT_BACKUP_DIR:?Set PERMANENT_BACKUP_DIR to your permanent backup path}"
IMAGE="docker.io/${DOCKERHUB_USER}/paralife-ai"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== 1. Backup (before touching anything) ==="
"${SCRIPT_DIR}/backup.sh" "$PERMANENT_BACKUP_DIR"

echo
echo "=== 2. Tag current production image for rollback ==="
STAMP="$(date +%Y%m%d-%H%M%S)"
CURRENT_ID="$(docker images -q paralife-ai:production || true)"
if [ -n "$CURRENT_ID" ]; then
  docker tag paralife-ai:production "paralife-ai:rollback-pre-${VERSION}-${STAMP}"
  echo "Rollback tag created: paralife-ai:rollback-pre-${VERSION}-${STAMP}"
else
  echo "No existing paralife-ai:production image found — skipping rollback tag (fresh install?)."
fi

echo
echo "=== 3. Pull and tag ${IMAGE}:${VERSION} ==="
docker pull "${IMAGE}:${VERSION}"
docker images --no-trunc "${IMAGE}:${VERSION}"
docker tag "${IMAGE}:${VERSION}" paralife-ai:production
docker tag "${IMAGE}:${VERSION}" "paralife-ai:${VERSION}"

echo
echo "=== 4. Recreate ==="
docker compose -f compose.yaml config >/tmp/compose-check.yaml 2>&1 && echo "compose config OK" || { cat /tmp/compose-check.yaml; exit 1; }
docker compose -f compose.yaml up -d
sleep 3
docker compose -f compose.yaml ps
curl -fsS http://127.0.0.1:8380/health && echo " -> health OK"
docker logs paralife-ai --tail 30

echo
echo "Deployed ${VERSION} (rollback tag: paralife-ai:rollback-pre-${VERSION}-${STAMP})."
echo "Now verify the actual feature this release changed — a health check alone is not enough."
