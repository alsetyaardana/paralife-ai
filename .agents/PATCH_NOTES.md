# Patch Notes — Paralife AI

> File ini adalah catatan perubahan hidup (living changelog) yang WAJIB diperbarui oleh agen AI setiap kali menyelesaikan task apapun yang mengubah kode, konfigurasi, atau struktur proyek.

---

## [2026-06-27] — Refactoring & Setup Lokal

### 🏗️ Refactoring Monolith → Feature-Based Architecture
- `main.py` dipecah dari 2.400+ baris menjadi 227 baris bersih
- Semua domain bisnis diisolasi ke `app/features/` (8 modul: ai, ardfinance, ardspace, backup, files, notes, tools, workspace)
- Modul fondasi dipindahkan ke `app/core/` (10 file: auth, config, crypto, database, attachments, helpers, migrations, schemas, serializers)
- Test suite diperbarui: 18/18 tests passed ✅

### 🔧 Bugfix
- `publish_image_webhook_url` tidak pernah terisi saat user menyimpan settings → diperbaiki di `app/features/ai/router.py` agar otomatis menyalin nilai dari `publish_content_webhook_url`

### 🏷️ Rename: kendali → paralife-ai
- Semua referensi nama lama `kendali` diubah menjadi `paralife-ai`
- Cookie session: `kendali_session` → `paralife_ai_session`
- Database file: `kendali.db` → `paralife-ai.db`
- Prefix file backup: `kendali-*` → `paralife-ai-*`
- `.env.example` diperbarui

### 📦 Setup Environment Lokal
- File `.env` dibuat di `source/.env` dengan `APP_SECRET_KEY`, `DATABASE_PATH`, `UPLOAD_DIR`
- Database lokal `paralife-ai.db` di-generate otomatis saat server pertama kali dijalankan
- Dummy data di-seed: 5 project, 30 task, 50 activity, 10 data per entitas lainnya
- File fisik dummy (10 `.txt` + 10 `.pdf`) dibuat di `source/data/uploads/`

### 📚 Dokumentasi .agents
- `AGENTS.md` ditulis ulang dengan state environment aktual
- `rules/architecture.md`, `rules/tech-stack.md`, `rules/data-handling.md` diperbarui
- 5 skills dibuat: `feature-development`, `database-schema`, `n8n-integration`, `testing`, `pusher`

---

*Format entri baru:*
```
## [YYYY-MM-DD] — Judul Singkat

### Kategori (🏗️ Feature / 🔧 Bugfix / 🏷️ Chore / 📚 Docs / 🚀 Deploy)
- Deskripsi perubahan
- File yang diubah: `path/ke/file.py`
- Jika bugfix: sebutkan root cause dan solusinya
```

## [2026-06-27] ??? UI Fixes & Cache Busting v1.2

### ?? Bugfix
- Memperbaiki layout \Routine-card\ di mobile yang sebelumnya hanya membentang 50% menjadi lebar penuh (\width: 100%\) menggunakan \lex-direction: column\.
- Meratakan antarmuka Custom Select di Focus Timer. Teks pilihan kini rata tengah absolut (memakai trik penyeimbang CSS \::before 16px\), sementara daftar opsi *dropdown* (saat terbuka) tetap rata kiri.
- Menyelaraskan lencana "Status" pada \Today Schedule & Workload\ menjadi cetak tebal murni (\<b>\), mengikuti saudara statistiknya. Khusus status "Berat" menggunakan warna merah.
- Memasukkan lencana "Skor Minggu Ini" ke dalam pilar susunan *Grid Stats* \Routine Monitor\ (sebanyak 5 kotak) agar selaras dengan indikator lainnya, meninggalkan letak awalnya di tajuk (*header*).
- File yang diubah: \source/app/static/app-v1.2.js\, \source/app/static/app-v1.2.css\

### ?? Deploy / Chore
- Memecahkan masalah ralat pembaharuan aset di *production* akibat tembolok (*cache*) agresif dari peladen/peramban.
- **Solusi (Hard Versioning)**: Memperbarui nama file secara fisik ke **v1.2** dan memperbarui penautan di kerangka dasar HTML.
- **Aset diganti nama**:
  - \source/app/static/app-v1.1.css\ ? \source/app/static/app-v1.2.css\
  - \source/app/static/app-v1.1.js\ ? \source/app/static/app-v1.2.js\
- **File yang diubah**: \source/app/templates/dashboard.html\ (Pembaruan tautan rujukan dan pembobol cache \?v=v1.2\).
