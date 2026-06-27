---
name: database-schema
description: Referensi lengkap semua model database, relasi antar tabel, constraint, dan panduan migrasi untuk proyek Paralife AI. Aktif ketika task menyebut model, tabel, kolom, relasi, atau database.
---

# Skill: Database Schema — Paralife AI

## Stack
- **Database**: SQLite (wajib dipertahankan, TIDAK boleh diganti)
- **ORM**: SQLAlchemy 2.x dengan `Mapped` types
- **File Schema**: `source/app/models.py` (single source of truth)
- **Lokasi DB Lokal**: `source/data/paralife-ai.db`
- **Lokasi DB Production**: `/app/data/paralife-ai.db` (di dalam Docker volume)

---

## Ringkasan Tabel & Relasi

### `users`
Akun pengguna aplikasi.
- `id`, `username` (unique), `password_hash`, `is_active`, `created_at`, `password_changed_at`

### `auth_sessions`
Session login aktif.
- FK → `users.id` (CASCADE DELETE)
- `token_hash` (PK), `csrf_token`, `expires_at`, `user_agent`

### `login_attempts`
Log percobaan login (rate limiting).
- `ip_address`, `attempted_at`, `successful`

### `categories`
Kategori untuk workspace & ardspace.
- `module` ∈ `['workspace', 'ardspace']`
- UniqueConstraint: `(module, name)`

### `projects`
Proyek kerja.
- FK → `categories.id` (SET NULL)
- `module` ∈ `['workspace', 'ardspace']`
- `status` ∈ `['active', 'done', 'archived']`
- Memiliki banyak `tasks` (CASCADE DELETE)

### `tasks`
Tugas dalam sebuah project.
- FK → `projects.id` (CASCADE DELETE)
- `quadrant` ∈ `['Q1', 'Q2', 'Q3', 'Q4']`
- `status` ∈ `['todo', 'doing', 'pending', 'done', 'archived']`
- `progress` 0–100

### `activities`
Aktivitas mandiri (tidak terikat project).
- FK → `categories.id` (SET NULL)
- `module` ∈ `['workspace', 'ardspace']`
- `quadrant` ∈ `['Q1', 'Q2', 'Q3', 'Q4']`
- `status` ∈ `['todo', 'doing', 'pending', 'done', 'archived']`

### `areas`
Area kehidupan / domain (untuk Routines & Playbooks).
- `module` ∈ `['workspace', 'ardspace']`
- `status` ∈ `['active', 'paused', 'archived']`
- Memiliki banyak `routines` dan `playbooks` (CASCADE DELETE)

### `playbooks`
SOP / templat kerja terstruktur.
- FK → `areas.id` (SET NULL)
- `module` hanya `'workspace'`
- `status` ∈ `['active', 'paused', 'archived']`

### `routines`
Rutinitas berulang.
- FK → `areas.id` (SET NULL)
- `module` ∈ `['workspace', 'ardspace']`
- `cadence` ∈ `['daily', 'weekly', 'weekday', 'custom']`
- `status` ∈ `['active', 'paused', 'archived']`

### `routine_logs`
Log eksekusi rutinitas.
- FK → `routines.id` (CASCADE DELETE)
- UniqueConstraint: `(routine_id, done_date)`

### `note_categories` & `notes`
Catatan / jurnal / blog.
- FK → `note_categories.id` (SET NULL)
- `entry_type` ∈ `['diary', 'journal', 'insight', 'technical', 'draft_blog', 'public_blog']`
- `status` ∈ `['draft', 'ready', 'published', 'archived']`
- `visibility` ∈ `['internal', 'public']`
- `slug` harus unik

### `attachments`
File yang dilampirkan ke entitas lain.
- FK → `users.id` (CASCADE DELETE)
- `entity_type` ∈ `['project', 'task', 'activity', 'note', 'work_asset']`
- `stored_name` & `relative_path` harus unik
- Index: `(entity_type, entity_id)`

### `work_assets`
Aset kerja (dokumen, deck, gambar).
- FK → `projects.id` (SET NULL), `users.id` (CASCADE DELETE)
- `asset_type` ∈ `['deck', 'datasheet', 'document', 'image', 'link', 'other']`
- `status` ∈ `['ready', 'draft', 'archived']`

### `ai_settings`
Konfigurasi AI (singleton, id=1 selalu).
- Menyimpan encrypted API keys dan webhook URLs
- `ai_capture_mode` ∈ `['deepseek', 'gemini', 'chatgpt', 'custom']`

### `tool_shortcuts`
Shortcut link di dashboard.
- `title`, `icon`, `url`, `sort_order`

---

## Aturan Migrasi

- DILARANG mengubah skema via `Base.metadata.drop_all()` di production.
- Gunakan file `app/core/migrations.py` untuk migrasi aman (ALTER TABLE).
- Selalu tambahkan kolom baru dengan nilai `DEFAULT` agar backward compatible.
