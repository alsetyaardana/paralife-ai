## Tech Stack - Paralife AI

The lockfiles and Dockerfile are authoritative; version numbers must be read from current source.

### Backend

- Python 3.13 production image.
- FastAPI, Uvicorn, SQLAlchemy 2, SQLite, Pydantic 2/pydantic-settings.
- Argon2 password hashing; Fernet encryption via `cryptography`.
- httpx for AI/n8n calls; markdown-it-py for authenticated previews; openpyxl for Finance imports.
- No Jinja/template engine. FastAPI serves the generated React SPA.

### Web and Android

- React 18, TypeScript, React Router, Lucide React, Vite, Vitest, Testing Library, and ESLint.
- Kotlin, Jetpack Compose, Hilt, Retrofit/OkHttp, and established Android persistence libraries.

### Deployment and tests

- Docker Compose; multi-stage Node/Python image; non-root UID 10001; one Uvicorn worker for SQLite.
- Backend tests use isolated SQLite configured by `backend/tests/conftest.py`.
- Dependency sources of truth: `backend/requirements*.txt`, `web/package*.json`, and Android Gradle catalogs.

Do not add a third-party library without a concrete requirement and review. Do not replace SQLite or shared backend/domain rules without owner-approved architecture and migration decisions.
