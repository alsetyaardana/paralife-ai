---
name: n8n-integration
description: Kontrak integrasi antara Paralife AI dan n8n webhook. Aktif ketika task menyebut n8n, webhook, publish blog, unpublish, atau integrasi otomasi eksternal.
---

# Skill: n8n Integration - Paralife AI

1. Inspect Notes and AI routers/services; source is authoritative.
2. Publish URLs live in `ai_settings` and are configured through authenticated Settings. Both publish fields update together. Never commit a real webhook URL.
3. Endpoints require session + CSRF. Validate HTTP(S), never forward cookie/CSRF data, never expose raw upstream bodies, and update local state only after success.
4. Mock httpx or use an explicitly disposable n8n test listener. Never invoke production n8n during repository tests/audits.
5. Preserve the current publish payload:

```json
{"action":"publish","title":"...","date":"YYYY-MM-DD","category":"...","keyword":"...","slug":"...","content":"...","images":[]}
```

Unpublish sends `action`, `slug`, and `image_filenames`; image uploads use multipart with `type=image` and `slug` query parameters.
6. Add failure/sanitization tests and update `.agents/PATCH_NOTES.md`.
