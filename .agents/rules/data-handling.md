## Data Handling — Aturan Pengelolaan Data

### Larangan Utama

- **Dilarang hardcode data** di dalam komponen aplikasi utama, HTML, atau JavaScript.
- **Dilarang menempelkan kredensial** (API key, token, password) ke dalam prompt, chat, atau kode sumber — selalu gunakan `.env`.
- **Dilarang push `.env` ke Git** — file ini sudah masuk `.gitignore`.
- **Dilarang push `data/paralife-ai.db` ke Git** — database lokal adalah data testing, bukan production.

### Sumber Data yang Valid

- Semua data UI harus berasal dari **endpoint API** (`/api/...`) yang memanggil SQLite via SQLAlchemy.
- Jika butuh data untuk testing UI secara lokal, gunakan **database seeder** (`seed.py` yang dijalankan satu kali), bukan hardcode di HTML/JS.

### Pengelolaan Secret & Konfigurasi

| Lokasi | Tujuan |
|---|---|
| `backend/.env` | Konfigurasi lokal (tidak di-commit) |
| `backend/.env.example` | Template untuk setup production baru |
| `app/core/config.py` | Kelas `Settings` yang membaca `.env` via Pydantic |
| `app/core/crypto.py` | Enkripsi/dekripsi API key sebelum disimpan ke DB |

### Pengelolaan Database

- **Lokal**: `backend/data/paralife-ai.db` — boleh dihapus/reset kapan saja untuk testing.
- **Production**: Docker volume `paralife_ai_data:/app/data` — **TIDAK BOLEH dihapus atau ditimpa**.
- Migrasi schema dilakukan via `app/core/migrations.py` menggunakan `ALTER TABLE` yang aman (tidak `DROP TABLE`).

### Upload File

- File yang diupload disimpan di direktori `UPLOAD_DIR` (baca dari `.env`).
- Metadata file (nama asli, nama tersimpan, path, mime type, ukuran) dicatat di tabel `attachments` dan `work_assets`.
- Format nama file tersimpan: UUID hex (mencegah konflik dan menghindari path traversal).
