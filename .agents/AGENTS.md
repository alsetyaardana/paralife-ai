# Buku Pedoman Agentic Engineering — Paralife AI

> Dokumen ini adalah sumber kebenaran tunggal untuk semua agen AI yang bekerja di proyek ini.
> Baca seluruh direktori `.agents/rules/` dan semua `skills/` sebelum mulai mengeksekusi task apapun.

---

## 1. Prinsip Utama (Tidak Boleh Dilanggar)

- **Pengguna adalah Arsitek**: Agen AI hanya eksekutor. Keputusan arsitektur, keamanan, dan logika sistem mutlak berada di tangan pengguna.
- **Dilarang mengubah keputusan arsitektural** tanpa persetujuan eksplisit (contoh: mengganti database, menambah framework baru, mengubah struktur folder utama).
- **Living Documentation**: Setiap kali modul selesai dikerjakan, agen AI **wajib** memperbarui dokumentasi teknis yang relevan secara real-time.
- **Patch Notes Wajib**: Setiap task yang mengubah kode, konfigurasi, atau struktur proyek **WAJIB** ditutup dengan menambahkan entri baru di `.agents/PATCH_NOTES.md`. Ini tidak opsional.

---

## 2. Environment & Stack (State Aktual)

| Aspek | Nilai |
|---|---|
| **Python** | 3.10.11 |
| **SQLite** | 3.40.1 |
| **Framework** | FastAPI 0.115.12 |
| **ORM** | SQLAlchemy 2.0.41 |
| **App Name** | Paralife AI |
| **Cookie Session** | `paralife_ai_session` |
| **DB Lokal** | `backend/data/paralife-ai.db` |
| **DB Production** | `/app/data/paralife-ai.db` (Docker volume) |
| **Upload Dir Lokal** | `backend/data/uploads/` |
| **Upload Dir Production** | `/app/data/uploads/` |
| **URL Lokal** | `http://127.0.0.1:8000` |
| **URL Production** | `https://hub.alindra.my.id` |
| **Port Production** | `10.10.4.200:8380` |
| **Container** | `paralife-ai` (Docker Compose) |

---

## 3. Struktur Direktori Aktual

```
Paralife AI/
├── .agents/                    ← Buku pedoman AI (kamu ada di sini)
│   ├── AGENTS.md
│   ├── rules/
│   │   ├── architecture.md
│   │   ├── data-handling.md
│   │   └── tech-stack.md
│   └── skills/
│       ├── feature-development/SKILL.md
│       ├── database-schema/SKILL.md
│       ├── n8n-integration/SKILL.md
│       ├── testing/SKILL.md
│       └── pusher/SKILL.md
└── backend/
    ├── .env                    ← Secret key & konfigurasi lokal
    ├── .env.example            ← Template untuk server production
    ├── requirements.txt
    ├── Dockerfile
    ├── compose.yaml
    ├── setup-docker.sh
    ├── data/
    │   ├── paralife-ai.db      ← Database lokal (JANGAN push ke git)
    │   └── uploads/            ← File upload lokal
    └── app/
        ├── main.py             ← Entry point (~227 baris)
        ├── models.py           ← Single source of truth schema DB
        ├── cli.py              ← CLI admin (create-admin, reset-password)
        ├── core/               ← Modul fondasi (10 file)
        │   ├── auth.py
        │   ├── config.py
        │   ├── crypto.py
        │   ├── database.py
        │   ├── attachments.py
        │   ├── helpers.py
        │   ├── migrations.py
        │   ├── schemas.py
        │   └── serializers.py
        ├── features/           ← Domain bisnis (8 fitur)
        │   ├── ai/             ← router.py + service.py
        │   ├── ardfinance/     ← router.py (placeholder)
        │   ├── ardspace/       ← router.py
        │   ├── backup/         ← router.py
        │   ├── files/          ← router.py
        │   ├── notes/          ← router.py
        │   ├── tools/          ← router.py
        │   └── workspace/      ← router.py
        ├── static/
        └── templates/
```

---

## 4. Manajemen Context Window

- Hanya pindai dan modifikasi file yang **100% relevan** dengan fitur yang sedang dikerjakan.
- Untuk task di domain `workspace`, cukup buka `features/workspace/router.py` dan modul `core/` yang dibutuhkan.
- DILARANG membuka seluruh `app/` jika hanya mengerjakan satu fitur.

---

## 5. Skill yang Tersedia

Skill akan otomatis aktif berdasarkan kata kunci di dalam task:

| Skill | Kata Kunci Trigger |
|---|---|
| `feature-development` | tambah fitur, buat endpoint, router baru |
| `database-schema` | model, tabel, kolom, relasi, migrasi, database |
| `n8n-integration` | n8n, webhook, publish blog, unpublish |
| `testing` | test, pytest, unit test, pengujian |
| `pusher` | deploy, push ke server, naik ke production, rilis, release |
