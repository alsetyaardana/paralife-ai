# 05 — Data Model

## Existing tables

- users
- auth_sessions
- login_attempts
- categories
- projects
- tasks
- activities
- note_categories
- notes
- attachments
- ai_settings
- areas
- routines
- routine_logs
- playbooks
- work_assets
- tool_shortcuts
## Relationship utama

```text
Category 1 ── N Project
Category 1 ── N Activity
Project  1 ── N Task
User     1 ── N AuthSession
User     1 ── N Attachment
Area     1 ── N Routine
Area     1 ── N Playbook
Routine  1 ── N RoutineLog
Project  1 ── N WorkAsset
User     1 ── N WorkAsset
```

Attachment menggunakan polymorphic reference:

- entity_type
- entity_id

## Status

### Project

- active
- done
- archived

### Task / Activity

- todo
- doing
- done
- archived

### Note

- draft
- ready
- published
- archived

Visibility:

- internal
- public

## Spesifikasi Tabel Baru (V1)

### `areas`
- **Tabel**: `areas` (Model: `Area`)
- **Kolom**: `id`, `module` (workspace/ardspace), `name`, `purpose`, `color`, `status`
- **Relasi**: 1 to N ke `Routine`, 1 to N ke `Playbook`

### `routines`
- **Tabel**: `routines` (Model: `Routine`)
- **Kolom**: `id`, `area_id`, `module`, `title`, `cadence` (daily/weekly/weekday/custom), `days`, `time_window_start`, `time_window_end`, `estimate_minutes`, `checklist`, `description`, `status`
- **Relasi**: Many to 1 ke `Area`

### `routine_logs`
- **Tabel**: `routine_logs` (Model: `RoutineLog`)
- **Kolom**: `id`, `routine_id`, `done_date`
- **Constraint**: `UQ(routine_id, done_date)`
- **Relasi**: Many to 1 ke `Routine`

### `playbooks`
- **Tabel**: `playbooks` (Model: `Playbook`)
- **Kolom**: `id`, `area_id`, `module` (workspace), `title`, `purpose`, `trigger_context`, `checklist`, `version`
- **Relasi**: Many to 1 ke `Area`

### `work_assets`
- **Tabel**: `work_assets` (Model: `WorkAsset`)
- **Kolom**: `id`, `title`, `asset_type` (deck/datasheet/document/image/link/other), `file fields`, `related_project_id`, `user_id`
- **Relasi**: Many to 1 ke `Project`, Many to 1 ke `User`

### `tool_shortcuts`
- **Tabel**: `tool_shortcuts` (Model: `ToolShortcut`)
- **Kolom**: `id`, `title`, `icon`, `url`, `sort_order`

## Migration requirement

Saat V2 menambah schema:

- gunakan migration eksplisit
- backup SQLite sebelum migration
- migration harus idempotent atau versioned
- jangan hanya mengandalkan `create_all()` untuk perubahan kolom
- sediakan rollback atau restore procedure

## Kandidat V2

### Project

Tambahkan:

- `work_type`
- optional customer/channel/principal reference hanya bila kebutuhan nyata terbukti

### Activity

Tambahkan:

- `related_project_id` nullable
- pertahankan `activity_type` untuk compatibility

Hindari schema baru untuk recurring sebelum manual + AI flow stabil.
