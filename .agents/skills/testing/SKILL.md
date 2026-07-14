---
name: testing
description: SOP lengkap untuk menjalankan test suite Paralife AI, setup environment pengujian, dan memahami struktur conftest. Aktif ketika task menyebut test, pytest, unit test, atau pengujian.
---

# Skill: Testing - Paralife AI

1. Inspect package/requirements and relevant test configuration.
2. In a clean checkout, build the SPA before the full backend suite because `/health` verifies generated static assets.
3. Use a disposable `APP_SECRET_KEY`; never load production environment or data.
4. Run:

```powershell
Set-Location web
npm ci
npm run lint
npm run typecheck
npm run test -- --run
npm run build

Set-Location ..\backend
$env:APP_SECRET_KEY = 'replace-with-disposable-test-secret-at-least-32-chars'
python -m pytest tests -q
python -m compileall app tests
```

5. Add regression coverage for confirmed bugs and never weaken assertions merely to pass.
6. Record actual counts and labels in `.agents/PATCH_NOTES.md`; do not freeze counts in canonical setup docs.

Use isolated fixtures/mocks. Never point tests at production, valued local databases, or real n8n webhooks.
