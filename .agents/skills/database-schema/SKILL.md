---
name: database-schema
description: Referensi semua model database, relasi, constraint, dan panduan migrasi Paralife AI. Aktif ketika task menyebut model, tabel, kolom, relasi, atau database.
---

# Skill: Database Schema - Paralife AI

`backend/app/models.py` and migrations are authoritative.

1. Read impacted models, relationships, constraints, schemas, serializers, queries, tests, and migrations.
2. Preserve compatibility. New non-null columns need safe defaults and explicit `Mapped[...]` types.
3. Add an idempotent SQLite migration. Inspect schema rather than swallowing arbitrary migration errors.
4. Test representative legacy migration and a second idempotent run, then run the full backend gate with disposable data.
5. Update current data/API docs and `.agents/PATCH_NOTES.md`.

Never drop/truncate/replace valued data without approval and verified backup. Production database is `/app/data/paralife-ai.db`; verify migrations against a copy. The current model is single-owner/shared-data.
