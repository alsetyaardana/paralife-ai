## Tech Stack — Paralife AI (State Aktual)

### Backend
- **Language**: Python 3.10.11
- **Framework**: FastAPI 0.115.12
- **Server**: Uvicorn 0.34.3 (dengan `--workers 1` di production)
- **ORM**: SQLAlchemy 2.0.41 (dengan `Mapped` types / deklaratif modern)
- **Database**: SQLite 3.40.1 via SQLAlchemy — **WAJIB dipertahankan, tidak boleh diganti**
- **Auth**: Argon2 (`argon2-cffi 25.1.0`) untuk hashing password
- **Enkripsi**: `cryptography 45.0.4` untuk enkripsi API keys di database
- **Validasi**: Pydantic 2.13.4 + `pydantic-settings 2.9.1`
- **Template Engine**: Jinja2 3.1.6
- **HTTP Client**: httpx 0.28.1 (untuk panggilan API ke AI provider & n8n)
- **Markdown Parser**: `markdown-it-py 3.0.0`

### Frontend
- **HTML / Vanilla JS / CSS murni** — tanpa framework frontend apapun
- Template disimpan di `app/templates/`
- Aset statis di `app/static/`

### Testing
- **pytest 9.1.1** + `pytest-asyncio 1.4.0`
- Database testing: **SQLite in-memory** (tidak menyentuh file DB asli)
- Test files: `backend/tests/`

### Deployment
- **Containerisasi**: Docker + Docker Compose (`compose.yaml`)
- **Base image**: `python:3.12-slim`
- **User container**: `kendali` (UID 10001, non-root)

### Batasan Dependensi (KETAT)
- **DILARANG** menambahkan library pihak ketiga baru tanpa izin eksplisit Arsitek.
- Referensi dependency yang valid: `backend/requirements.txt`
- Satu-satunya pengecualian: library `Faker` boleh diinstal sementara untuk kebutuhan *seeder* lokal saja.
