---
name: pusher
description: SOP deployment ke server production Paralife AI. Aktif ketika task menyebut deploy, push ke server, naik ke production, rilis, atau release. Mencakup backup otomatis, perbandingan database, dan pembuatan laporan.
---

# Skill: Pusher — Deploy ke Production

## ⚡ PROSEDUR EKSEKUSI (Wajib Diikuti Urutan Ini)

Setiap kali task meminta deployment ke production, eksekusi langkah berikut **secara berurutan tanpa dilewati**:

### 🔒 LANGKAH 1 — Backup Database Production (WAJIB, TIDAK BOLEH DILEWATI)

Minta user menjalankan perintah ini di server production via SSH **sebelum apapun**:
```bash
docker exec paralife-ai python -c "
import shutil, datetime
src='/app/data/paralife-ai.db'
dst=f'/app/data/backup-pre-deploy-{datetime.date.today()}.db'
shutil.copy2(src, dst)
print('Backup OK:', dst)
"
```
**Tunggu konfirmasi dari user bahwa backup berhasil sebelum lanjut ke langkah berikutnya.**

### 🔍 LANGKAH 2 — Cek Migrasi Schema
Jalankan di lokal untuk memverifikasi tidak ada perubahan schema yang tertinggal:
```powershell
cd "C:\Users\Admin\Documents\Paralife Android Worktree\backend"
python -c "from app.core.migrations import run_migrations; run_migrations(); print('Migrasi OK')"
```
Jika ada error atau ada kolom baru → update `app/core/migrations.py` terlebih dahulu.

### 🧪 LANGKAH 3 — Final Test Lokal
```powershell
python -m pytest tests/ -v
```
Deploy hanya boleh dilanjutkan jika **semua test passed**.

### 📦 LANGKAH 4 — Push Kode ke Server
Minta user menjalankan di server (sesuaikan dengan metode deploy yang digunakan):
```bash
# Jika menggunakan git pull di server
cd /path/to/paralife-ai/source
git pull origin main

# Build image baru
docker compose build --pull

# Restart container
docker compose up -d --force-recreate
```

### ✅ LANGKAH 5 — Verifikasi Health Check
Setelah container naik (tunggu ±20 detik), verifikasi:
```bash
docker compose ps
curl -s https://hub.alindra.my.id/health
```
Respons yang diharapkan: `{"status": "ok"}` atau HTTP 200.

### 📝 LANGKAH 6 — Buat Laporan Deploy & Update PATCH_NOTES.md (WAJIB)

Buat laporan deploy dan tambahkan entri ke `.agents/PATCH_NOTES.md`:

```markdown
## [YYYY-MM-DD] — Deploy ke Production

### 🚀 Deploy
- Ringkasan perubahan yang di-deploy: [daftar]
- Backup DB: `backup-pre-deploy-{TANGGAL}.db` ✅
- Migrasi schema: Tidak ada / Ada — [deskripsi]
- Test hasil lokal: XX/XX passed ✅
- Health check production: ✅ OK / ❌ GAGAL
- Catatan: [hal penting]
```

---

## Topologi Environment

| Aspek | Lokal (Testing) | Production |
|---|---|---|
| **URL** | `http://127.0.0.1:8000` | `https://hub.alindra.my.id` |
| **Database** | `backend/data/paralife-ai.db` | Docker volume `paralife_ai_data` |
| **Port** | `8000` | `10.10.4.200:8380` |
| **Cookie** | `paralife_ai_session` | `paralife_ai_session` |
| **Container** | ❌ Tidak ada | `paralife-ai` |

> [!CAUTION]
> Database lokal berisi **dummy/testing data**. JANGAN pernah menimpa database production dengan database lokal.

---

## Rollback Darurat

Jika setelah deploy ada masalah kritis, minta user jalankan:
```bash
# 1. Stop container
docker compose down

# 2. Restore backup
docker exec paralife-ai cp /app/data/backup-pre-deploy-TANGGAL.db /app/data/paralife-ai.db

# 3. Kembali ke versi sebelumnya & rebuild
git checkout HEAD~1 && docker compose build && docker compose up -d
```
