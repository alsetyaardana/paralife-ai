# 00 — Current State

## Status production

Kendali saat ini sudah berjalan dan dapat digunakan melalui:

- Host publik: `hub.alindra.my.id`
- OS: Ubuntu
- Deployment: Docker Compose
- HTTP service internal: FastAPI/Uvicorn
- Database: SQLite persistent Docker volume
- Cloudflare Tunnel: sudah dikelola di luar project ini
- User model: single account, registrasi publik tidak tersedia

## Modul aktif

### Workspace

Untuk pekerjaan profesional:

- Category
- Project
- Task
- Activity
- Ringkasan
- Daftar
- Eisenhower
- Timebox

### Ardspace

Untuk task dan project pribadi dengan engine yang sama seperti Workspace.

### Ardnotes

Untuk:

- diary
- journal
- insight
- technical note
- draft blog
- public blog

### Fitur Tambahan

- Command Day
- Focus Timer
- Area & Routine
- Playbook
- Worknowledge
- Tools

### AI Stage 2

UI dan endpoint integrasi sudah tersedia, tetapi workflow n8n dan Google Calendar belum menjadi baseline stabil.

## Fix terakhir yang sudah terverifikasi

Item Task atau Activity dengan `status = done`:

- tidak muncul di Eisenhower
- tidak muncul di Timebox aktif
- tetap muncul di Daftar sebagai histori
- tetap mempertahankan quadrant

Frontend aktif menggunakan:

`app/static/app-20260623-r20.js`

Template dashboard harus mereferensikan asset tersebut atau versi cache-busted yang lebih baru.

## Fase produk saat ini

Fokus utama:

1. manual testing
2. perbaikan bug
3. pembuktian flow
4. AI Helper MVP

Belum menjadi prioritas:

- recurring task
- native Android widget
- multi-user
- role/permission
- horizontal scaling
