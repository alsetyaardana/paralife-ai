#!/usr/bin/env bash
# Build, verify, smoke-test, and push a production image to Docker Hub.
# Run on the dev machine (never on the VPS). See docs/deployment/DEPLOYMENT.md.
#
# Usage: DOCKERHUB_USER=<user> scripts/build_and_push.sh <version e.g. v1.0.0>
#
# Requires `docker login` to already be done for DOCKERHUB_USER — this script
# never handles credentials itself.

set -euo pipefail

VERSION="${1:?Usage: scripts/build_and_push.sh <version, e.g. v1.0.0>}"
DOCKERHUB_USER="${DOCKERHUB_USER:?Set DOCKERHUB_USER, e.g. DOCKERHUB_USER=alsetyaardana}"
IMAGE="docker.io/${DOCKERHUB_USER}/paralife-ai"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Working tree has uncommitted tracked changes. Commit or stash before building." >&2
  git status --short --untracked-files=no >&2
  exit 1
fi

SHORT_SHA="$(git rev-parse --short HEAD)"
echo "Building ${IMAGE}:${VERSION} (also tagged :${SHORT_SHA}) from commit ${SHORT_SHA}..."

docker build --pull=false -f backend/Dockerfile \
  -t "${IMAGE}:${VERSION}" \
  -t "${IMAGE}:${SHORT_SHA}" \
  .

echo "Verifying installed package versions..."
docker run --rm "${IMAGE}:${VERSION}" python -c "
import fastapi, sqlalchemy, httpx
from importlib.metadata import version
print('fastapi', fastapi.__version__, 'sqlalchemy', sqlalchemy.__version__, 'httpx', httpx.__version__, 'mcp', version('mcp'))
"

echo "Smoke testing on a disposable container..."
docker run --rm -d --name paralife-smoke-buildpush \
  -e APP_SECRET_KEY="disposable-smoke-test-secret-key-12345678" \
  -e APP_HOSTS="localhost,127.0.0.1" \
  -p 18382:8000 "${IMAGE}:${VERSION}"
sleep 4
STATUS="$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:18382/health || echo 000)"
docker logs paralife-smoke-buildpush --tail 20 || true
docker stop paralife-smoke-buildpush >/dev/null 2>&1 || true

if [ "$STATUS" != "200" ]; then
  echo "Smoke test FAILED (health returned ${STATUS}). Not pushing." >&2
  exit 1
fi
echo "Smoke test passed (health 200)."

echo "Pushing ${IMAGE}:${VERSION} and :${SHORT_SHA} to Docker Hub..."
docker push "${IMAGE}:${VERSION}"
docker push "${IMAGE}:${SHORT_SHA}"

echo
echo "Done. On the VPS, run:"
echo "  DOCKERHUB_USER=${DOCKERHUB_USER} PERMANENT_BACKUP_DIR=<path> scripts/deploy.sh ${VERSION}"
