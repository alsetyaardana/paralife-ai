#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="${1:-$(pwd)}"
cd "$PROJECT_DIR"

if [[ ! -f compose.yaml ]]; then
  echo "compose.yaml tidak ditemukan di $PROJECT_DIR" >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
fi

python3 - <<'PY'
from pathlib import Path
import secrets
p=Path('.env')
s=p.read_text()
needle='APP_SECRET_KEY=CHANGE_ME_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARS'
if needle in s:
    s=s.replace(needle, 'APP_SECRET_KEY='+secrets.token_urlsafe(48))
    p.write_text(s)
    print('APP_SECRET_KEY dibuat otomatis.')
else:
    print('APP_SECRET_KEY dipertahankan.')
PY

echo "Build image baru..."
docker compose build --pull

echo
echo "Buat akun dengan perintah berikut setelah script selesai:"
echo "docker compose run --rm paralife-ai python -m app.cli create-admin --username alindra"
echo
echo "Kemudian jalankan: docker compose up -d"
