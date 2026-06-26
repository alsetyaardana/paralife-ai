# Paralife AI

Clean install untuk Ubuntu menggunakan Docker, FastAPI, SQLite, dan single-account login.

## Fitur

- Workspace: Category → Project → Task dan standalone Activity
- Ardspace: Project → Task dan standalone Activity
- Eisenhower Matrix dan Timebox
- Ardnotes: diary, journal, technical note, draft/public blog
- Upload gambar, PDF, text, DOCX, XLSX, PPTX
- Preview gambar/PDF/text; download file lain
- Tombol **Insert** gambar ke Markdown Ardnotes
- Public blog di `/notes`
- AI Stage 2 menu siap untuk n8n Capture dan Plan My Day
- Full backup ZIP: SQLite + uploads
- Login single account, Argon2 password hash, server-side session, CSRF

## Instalasi aman tanpa mengganggu instalasi lama

Gunakan folder dan port berbeda saat testing:

```bash
mkdir -p /home/al/Workspace/paralife-ai
cd /home/al/Workspace/paralife-ai

cp .env.example .env
nano .env
```

Default port package ini adalah `8380`, sehingga bisa berjalan paralel dengan service lama.

Generate secret dan build:

```bash
./install-fresh.sh "$PWD"
```

Buat akun:

```bash
docker compose run --rm paralife-ai \
  python -m app.cli create-admin --username alindra
```

Jalankan:

```bash
docker compose up -d
docker compose ps
curl http://127.0.0.1:8380/health
```

Set Cloudflare Tunnel existing ke:

```text
http://localhost:8380
```

Tidak ada container Cloudflare, Nginx, Caddy, atau reverse proxy di package ini.

## Cookie HTTPS

Untuk akses lewat Cloudflare HTTPS:

```env
COOKIE_SECURE=true
```

Untuk test langsung melalui `http://127.0.0.1:8380`, sementara gunakan:

```env
COOKIE_SECURE=false
```

Setelah mengubah `.env`:

```bash
docker compose up -d --force-recreate
```

## Password

Ganti password:

```bash
docker compose run --rm paralife-ai \
  python -m app.cli reset-password --username alindra
```

Password tidak ditulis ke `.env`, compose, source, atau command history.

## Attachment

File tersimpan di Docker volume:

```text
/app/data/uploads/YYYY/MM/
```

Metadata berada di SQLite. Menu **Files** tersedia pada Project, Task, dan Activity. Pada Ardnotes, panel upload selalu tampil di bawah editor. Untuk gambar, tombol **Insert** memasukkan:

```markdown
![nama-file](/media/attachment-id)
```

Media hanya dapat diakses publik jika note berstatus `published` dan visibility `public`.

## AI Stage 2

Buka menu **AI Stage 2**, masukkan webhook Capture/Plan n8n dan bearer token. Token dienkripsi di SQLite menggunakan `APP_SECRET_KEY`.

Lihat `docs/N8N_CONTRACT_V1_REFERENCE.md` dan `docs/N8N_CONTRACT_V2_DRAFT.md` untuk format request/response.

## Backup

Dashboard menyediakan:

- Full Backup ZIP: snapshot SQLite + uploads
- JSON Export

Jangan menjalankan:

```bash
docker compose down -v
```

karena opsi `-v` menghapus volume.

## Stable asset version used by this release

This release uses versioned frontend assets to prevent Cloudflare/browser cache mixing:

```text
app/static/app-20260623-r20.css
app/static/app-20260623-r20.js
```

All templates have been updated to reference these filenames. We also use a cache-buster parameter `?v=dark38` in `dashboard.html` to instantly force cache invalidation without requiring a hard refresh.
