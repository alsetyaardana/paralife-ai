---
name: database-schema
description: Referensi lengkap semua model database, relasi antar tabel, constraint, dan panduan migrasi untuk proyek Paralife AI. Aktif ketika task menyebut model, tabel, kolom, relasi, atau database.
---

# Skill: Database Schema — Paralife AI

## ⚡ PROSEDUR EKSEKUSI (Wajib Diikuti Urutan Ini)

Setiap kali task melibatkan perubahan model atau skema database:

### LANGKAH 1 — Baca Model yang Relevan
Buka `backend/app/models.py` dan fokus hanya pada model yang terdampak.

### LANGKAH 2 — Tambahkan Kolom/Model di models.py
- Tambahkan kolom dengan nilai `DEFAULT` yang aman agar backward compatible.
- Selalu sertakan tipe `Mapped[...]` yang eksplisit.

### LANGKAH 3 — Tambahkan Migrasi di migrations.py
**WAJIB** jika menambah kolom ke tabel yang sudah ada:
```python
# Di app/core/migrations.py
def run_migrations():
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE nama_tabel ADD COLUMN nama_kolom TEXT NOT NULL DEFAULT ''"))
            conn.commit()
        except Exception:
            pass  # kolom sudah ada
```

### LANGKAH 4 — Validasi Lokal
```powershell
cd "C:\Users\Admin\Documents\Paralife Android Worktree\backend"
python -c "from app.core.database import engine; from app.models import Base; Base.metadata.create_all(engine); print('OK')"
python -m pytest tests/ -v
```

### LANGKAH 5 — Update PATCH_NOTES.md (WAJIB)
```markdown
## [YYYY-MM-DD] — Nama Perubahan Schema

### 🏗️ Feature / 🔧 Bugfix
- Tabel: `nama_tabel`
- Perubahan: tambah kolom `nama_kolom` (tipe, default)
- Migrasi: ditambahkan di `app/core/migrations.py`
```

---

## Referensi Tabel

| Tabel | Relasi Utama | Constraint Penting |
|---|---|---|
| `users` | — | `username` unique |
| `auth_sessions` | → `users` CASCADE | `token_hash` PK |
| `login_attempts` | — | — |
| `categories` | — | `(module, name)` unique |
| `projects` | → `categories` SET NULL | `module` ∈ workspace/ardspace, `status` ∈ active/done/archived |
| `tasks` | → `projects` CASCADE | `quadrant` ∈ Q1-Q4, `progress` 0-100 |
| `activities` | → `categories` SET NULL | `module` ∈ workspace/ardspace |
| `areas` | — | `status` ∈ active/paused/archived |
| `playbooks` | → `areas` SET NULL | `module` hanya workspace |
| `routines` | → `areas` SET NULL | `cadence` ∈ daily/weekly/weekday/custom |
| `routine_logs` | → `routines` CASCADE | `(routine_id, done_date)` unique |
| `note_categories` | — | `name` unique |
| `notes` | → `note_categories` SET NULL | `slug` unique, `entry_type` & `status` & `visibility` enum |
| `attachments` | → `users` CASCADE | `stored_name` & `relative_path` unique |
| `work_assets` | → `projects` SET NULL, `users` CASCADE | `asset_type` & `status` enum |
| `ai_settings` | — | Singleton (id=1 selalu) |
| `tool_shortcuts` | — | — |

## Stack Database
- **Engine**: SQLite 3.40.1
- **ORM**: SQLAlchemy 2.0.41
- **DB Lokal**: `backend/data/paralife-ai.db`
- **DB Production**: `/app/data/paralife-ai.db` (Docker volume)
- **DILARANG**: DROP TABLE, truncate, atau replace DB production dengan DB lokal
