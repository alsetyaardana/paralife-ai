---
name: pusher
description: SOP deployment ke server production Paralife AI. Aktif ketika task menyebut deploy, push ke server, update production, naik ke server, rilis, atau release. Mencakup backup otomatis, perbandingan database, dan pembuatan laporan.
---

# Skill: Pusher — Deploy ke Production

Skill ini mengatur seluruh alur kerja deployment dari lokal ke server production Paralife AI secara aman.

## Topologi Environment

| Aspek | Lokal (Testing) | Production |
|---|---|---|
| **URL** | `http://127.0.0.1:8000` | `https://hub.alindra.my.id` |
| **Database** | `source/data/paralife-ai.db` | Docker volume `paralife_ai_data:/app/data` |
| **DB filename** | `paralife-ai.db` | `paralife-ai.db` |
| **Container** | ❌ Tidak ada | `paralife-ai` (Docker) |
| **Port** | `8000` | `10.10.4.200:8380` |
| **Cookie** | `paralife_ai_session` | `paralife_ai_session` |
| **Secret Key** | `source/.env` | `/app/.env` di server |
| **Upload dir** | `source/data/uploads/` | `/app/data/uploads/` |

---

## Perbedaan Database Lokal vs Production

> **KRITIS**: Database lokal adalah **dummy/testing data**. Database production adalah data nyata pengguna. JANGAN pernah menimpa database production dengan database lokal.

Perbedaan yang PASTI ada:
- Production memiliki user dan session nyata.
- Data activities, tasks, notes di production adalah data asli.
- AI Settings (API keys, webhook) di production sudah dikonfigurasi dan terenkripsi.
- Schema (struktur tabel) **harus sama** antara lokal dan production.

---

## SOP Deployment (Wajib Diikuti Urutan Ini)

### 🔒 LANGKAH 1: Backup Production Sebelum Apapun

Sebelum push kode apapun, ambil backup database production terlebih dahulu:

```bash
# Di server (via SSH)
docker exec paralife-ai python -c "
import shutil, datetime
src='/app/data/paralife-ai.db'
dst=f'/app/data/backup-pre-deploy-{datetime.date.today()}.db'
shutil.copy2(src, dst)
print('Backup OK:', dst)
"
```

### 🔍 LANGKAH 2: Cek Perbedaan Schema (Migrasi)

Bandingkan apakah ada perubahan model (`models.py`) yang memerlukan migrasi:

```bash
# Jalankan di lokal — periksa apakah migrations.py perlu diupdate
python -c "from app.core.migrations import run_migrations; run_migrations()"
```

Jika ada kolom baru di `models.py`, **wajib** tambahkan migrasi di `app/core/migrations.py` sebelum deploy.

### 🏗️ LANGKAH 3: Build Image Docker Baru

```bash
# Di direktori source/ di server (via SSH atau lokal jika registry dipakai)
docker compose build --pull
```

### 🚀 LANGKAH 4: Restart Container

```bash
docker compose up -d --force-recreate
```

### ✅ LANGKAH 5: Verifikasi Health Check

```bash
# Tunggu 20 detik lalu cek
docker compose ps
curl -s http://10.10.4.200:8380/health
```

---

## Backup Otomatis via API

Aplikasi memiliki endpoint backup bawaan. Gunakan ini untuk mengambil snapshot database sebelum perubahan besar:

```bash
# Dari lokal ke production (perlu session aktif)
curl -X POST https://hub.alindra.my.id/api/backup/json \
     -H "Cookie: paralife_ai_session=TOKEN" \
     -o "backup-$(date +%Y%m%d).json"
```

Atau gunakan fitur backup di UI: **Settings → Backup → Export JSON / Export ZIP**.

---

## Format Laporan Deployment (WAJIB)

Setiap kali selesai melakukan deployment, buat laporan dengan format berikut:

```markdown
# Laporan Deploy — {TANGGAL}

## Ringkasan Perubahan
- [Daftar fitur/bugfix yang di-deploy]

## Status Backup
- [ ] Backup production sebelum deploy: `backup-pre-deploy-{TANGGAL}.db`
- [ ] Verifikasi backup dapat dibuka

## Migrasi Database
- [ ] Tidak ada perubahan schema / Ada migrasi: [deskripsi]

## Hasil Health Check
- URL: https://hub.alindra.my.id/health
- Status: ✅ OK / ❌ GAGAL

## Catatan
- [Hal-hal penting yang perlu diingat]
```

---

## Rollback Darurat

Jika setelah deploy ada masalah kritis:

```bash
# 1. Hentikan container baru
docker compose down

# 2. Restore database dari backup
docker exec paralife-ai cp /app/data/backup-pre-deploy-TANGGAL.db /app/data/paralife-ai.db

# 3. Checkout ke versi kode sebelumnya
git checkout HEAD~1

# 4. Build & jalankan ulang
docker compose build && docker compose up -d
```
