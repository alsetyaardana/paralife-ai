---
name: feature-development
description: Panduan menambah fitur baru, membuat endpoint API, membuat router baru, atau mengembangkan logika bisnis baru pada aplikasi Paralife AI dengan arsitektur feature-based FastAPI.
---

# Skill: Feature Development - Paralife AI

1. Read relevant models, schemas, routers/services, client APIs, and current docs.
2. Keep shared business rules in the backend. Feature domains belong in `backend/app/features/<domain>/`; shared foundations belong in `backend/app/core/`.
3. Use `get_auth_context` for reads and `require_csrf` for mutations. Validate IDs, module boundaries, and input at the backend boundary.
4. Register routers in `backend/app/main.py`; do not couple APIs to temporary UI layout.
5. Follow Web typed API/component patterns and Android DTO -> Repository -> ViewModel -> Compose.
6. Add tests, run full relevant gates, and update current docs plus `.agents/PATCH_NOTES.md`.

SQLAlchemy models remain in `backend/app/models.py`. Finance may use its established feature schemas; shared schemas remain in `backend/app/core/schemas.py`. New dependencies require evidence and review.
