#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="${1:-$(pwd)}"
cd "$PROJECT_DIR"

if [[ ! -f app/templates/dashboard.html ]]; then
  echo "ERROR: app/templates/dashboard.html tidak ditemukan di:"
  pwd
  exit 1
fi

if [[ ! -d app/static ]]; then
  echo "ERROR: app/static tidak ditemukan."
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="backup/completed-filter-fix-$STAMP"
mkdir -p "$BACKUP_DIR"

cp -a app/templates/dashboard.html "$BACKUP_DIR/"
cp -a app/static/app*.js "$BACKUP_DIR/" 2>/dev/null || true

python3 - <<'PY'
from pathlib import Path
import re
import sys

STATIC = Path("app/static")
TEMPLATE = Path("app/templates/dashboard.html")

js_files = sorted(STATIC.glob("app*.js"))
if not js_files:
    raise SystemExit("ERROR: Tidak ditemukan file app*.js di app/static")


def find_matching_brace(text: str, open_pos: int) -> int:
    depth = 0
    in_string = None
    escaped = False
    i = open_pos

    while i < len(text):
        ch = text[i]

        if in_string:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == in_string:
                in_string = None
            i += 1
            continue

        if ch in ("'", '"', "`"):
            in_string = ch
            i += 1
            continue

        if ch == "/" and i + 1 < len(text):
            if text[i + 1] == "/":
                newline = text.find("\n", i + 2)
                if newline == -1:
                    return len(text) - 1
                i = newline + 1
                continue
            if text[i + 1] == "*":
                end = text.find("*/", i + 2)
                if end == -1:
                    raise ValueError("Komentar blok tidak ditutup")
                i = end + 2
                continue

        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return i

        i += 1

    raise ValueError("Kurung kurawal penutup tidak ditemukan")


def locate_function(text: str, name: str):
    patterns = [
        rf"function\s+{re.escape(name)}\s*\([^)]*\)\s*\{{",
        rf"const\s+{re.escape(name)}\s*=\s*\([^)]*\)\s*=>\s*\{{",
        rf"let\s+{re.escape(name)}\s*=\s*\([^)]*\)\s*=>\s*\{{",
    ]

    for pattern in patterns:
        match = re.search(pattern, text)
        if match:
            open_pos = text.find("{", match.start(), match.end())
            close_pos = find_matching_brace(text, open_pos)
            return match.start(), open_pos, close_pos

    return None


def ensure_active_items_helper(text: str) -> tuple[str, bool]:
    if re.search(r"function\s+activeItems\s*\(", text):
        return text, False

    location = locate_function(text, "allItems")
    if not location:
        raise ValueError("Fungsi allItems() tidak ditemukan")

    _, _, close_pos = location
    helper = (
        "\n\n"
        "function activeItems(module) {\n"
        "  return allItems(module).filter(item => item.status !== 'done');\n"
        "}\n"
    )
    return text[:close_pos + 1] + helper + text[close_pos + 1:], True


def patch_function_allitems(text: str, function_name: str) -> tuple[str, int]:
    location = locate_function(text, function_name)
    if not location:
        return text, 0

    start, open_pos, close_pos = location
    body = text[open_pos + 1:close_pos]

    count = body.count("allItems(state.section)")
    if count:
        body = body.replace("allItems(state.section)", "activeItems(state.section)")

    new_text = text[:open_pos + 1] + body + text[close_pos:]
    return new_text, count


def patch_file(path: Path):
    text = path.read_text(encoding="utf-8")
    original = text

    try:
        text, helper_added = ensure_active_items_helper(text)
    except ValueError as exc:
        return False, f"{path.name}: {exc}"

    matrix_before = text
    text, matrix_count = patch_function_allitems(text, "renderMatrix")

    timebox_before = text
    text, timebox_count = patch_function_allitems(text, "renderTimebox")

    if "activeItems(state.section)" not in text:
        return False, f"{path.name}: patch aktif tidak ditemukan setelah proses"

    changed = text != original
    if changed:
        path.write_text(text, encoding="utf-8")

    return changed, (
        f"{path.name}: helper={'added' if helper_added else 'existing'}, "
        f"matrix_replacements={matrix_count}, "
        f"timebox_replacements={timebox_count}"
    )


results = []
patched_paths = []

for path in js_files:
    changed, detail = patch_file(path)
    results.append(detail)
    if changed:
        patched_paths.append(path)

print("Hasil patch:")
for result in results:
    print("-", result)

if not patched_paths:
    # Bisa jadi file memang sudah benar, tetapi asset aktif masih lama.
    valid_paths = []
    for path in js_files:
        text = path.read_text(encoding="utf-8")
        if (
            "function activeItems" in text
            and "activeItems(state.section)" in text
        ):
            valid_paths.append(path)

    if not valid_paths:
        raise SystemExit(
            "ERROR: Tidak ada file yang berhasil dipatch dan tidak ada file "
            "yang sudah berisi activeItems()."
        )

    patched_paths = valid_paths

template_text = TEMPLATE.read_text(encoding="utf-8")
active_matches = re.findall(
    r"(app(?:-[A-Za-z0-9._-]+)?\.js)",
    template_text,
)
active_name = active_matches[-1] if active_matches else None

active_path = STATIC / active_name if active_name else None

if active_path and active_path.exists():
    source_path = active_path
else:
    source_path = patched_paths[-1]

source_text = source_path.read_text(encoding="utf-8")

# Pastikan source yang dipilih benar-benar sudah difilter.
if (
    "function activeItems" not in source_text
    or "activeItems(state.section)" not in source_text
):
    source_path = patched_paths[-1]
    source_text = source_path.read_text(encoding="utf-8")

new_name = "app-20260623-r4.js"
new_path = STATIC / new_name
new_path.write_text(source_text, encoding="utf-8")

template_text = re.sub(
    r"app(?:-[A-Za-z0-9._-]+)?\.js",
    new_name,
    template_text,
)
TEMPLATE.write_text(template_text, encoding="utf-8")

print()
print("Asset JS aktif sebelumnya:", active_name or "tidak terdeteksi")
print("Source asset yang dipakai:", source_path.name)
print("Asset JS baru:", new_name)
PY

echo
echo "=== Verifikasi file ==="
grep -n -A3 "function activeItems" app/static/app-20260623-r4.js
grep -n -A4 "function renderMatrix" app/static/app-20260623-r4.js
grep -n -A4 "function renderTimebox" app/static/app-20260623-r4.js
grep -n "app-20260623-r4.js" app/templates/dashboard.html

echo
echo "=== Rebuild Kendali ==="
docker compose build --no-cache kendali
docker compose up -d --force-recreate kendali

echo
echo "=== Status ==="
docker compose ps
docker compose logs --tail=80 kendali

HOST_PORT="$(
  grep -E '^HOST_PORT=' .env 2>/dev/null |
  tail -n1 |
  cut -d= -f2 || true
)"
HOST_PORT="${HOST_PORT:-8280}"

echo
echo "=== Health check ==="
curl -fsS "http://127.0.0.1:${HOST_PORT}/health" || true
echo

echo
echo "Selesai."
echo "Backup source berada di: $BACKUP_DIR"
echo "Buka dashboard lalu tekan Ctrl+F5."
