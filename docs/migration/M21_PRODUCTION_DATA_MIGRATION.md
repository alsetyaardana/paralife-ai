# M21 — Stabilization, Production Data Migration, and Release Readiness

Status: **PARTIALLY BLOCKED**
Last assessed: 2026-06-30
Branch: feature/web-redesign-prep

---

## Blocker — Production Database Inaccessible

The production database is stored in a Docker named volume: `paralife_ai_data:/app/data/kendali.db`.

Docker is NOT installed on this machine.

`Paralife-AI-Production/source/data/` contains only `uploads/` (no `.db` file).

**Owner action required:** To unblock migration phases 1-9, the owner must either:
1. Install Docker locally and extract the DB: `docker run --rm -v paralife_ai_data:/data alpine cat /data/kendali.db > kendali.db`
2. Manually copy `kendali.db` from the production container to a local accessible path

**Finance constraint:** Do not copy Finance tables from production. Finance source of truth is the current primary DB.

---

## Current Primary DB State (2026-06-30)

Path: `C:\Users\Admin\Documents\Paralife AI\source\data\paralife-ai.db`

| Table | Count | Notes |
|---|---|---|
| notes | 14 | — |
| note_categories | 4 | — |
| work_assets | 10 | — |
| tool_shortcuts | 10 | — |
| projects | 5 | — |
| tasks | 30 | — |
| activities | 52 | — |
| areas | 10 | — |
| routines | 10 | — |
| playbooks | 10 | — |
| transactions | 600 | Finance source of truth — DO NOT overwrite |
| accounts | 3 | Finance — DO NOT overwrite |
| finance_categories | 15 | Finance — DO NOT overwrite |
| attachments | 10 | Linked to notes/assets |
| ai_settings | 1 | — |
| routine_logs | 3 | — |
| focus_sessions | 2 | — |
| import_batches | 2 | Finance import history |
| import_batch_rows | 1172 | Finance import history |

---

## Migration Plan (blocked on production DB access)

### Phase 1 — Production DB Access (BLOCKED)
Extract `kendali.db` from Docker volume.

### Phase 2 — Schema Comparison
Compare tables and column definitions between production and current schema.
Note: production used `DATABASE_PATH=/app/data/kendali.db` and may be on a different schema version.

### Phase 3 — Backup Current Primary DB
```
cp paralife-ai.db paralife-ai.db.backup-pre-m21-YYYYMMDD
```

### Phase 4 — Non-Finance Data Audit
Identify rows in production for: notes, note_categories, work_assets, tool_shortcuts,
projects, tasks, activities, areas, routines, playbooks, ai_settings.

### Phase 5 — Conflict Resolution
Resolve ID conflicts between production and current DB.
Strategy: assign new IDs to production rows, update foreign keys.

### Phase 6 — Selective Import
Import only non-Finance tables from production.
Skip: transactions, accounts, finance_categories, import_batches, import_batch_rows.

### Phase 7 — File Migration
Copy production `uploads/` files to current `uploads/` directory.
The production `Paralife-AI-Production/source/data/uploads/` directory exists and is readable.

### Phase 8 — AI Settings Merge
Decide which AI settings (webhook URLs, encrypted keys) to carry forward.
Owner approval required — key values are encrypted.

### Phase 9 — Integrity Verification
Run referential integrity checks after migration.

### Phase 10 — Post-Migration Smoke Test
Browser test: Ardnotes, Worknowledge, Tools, Settings, Areas & Routines, Finance.

### Phase 11 — Security Audit
No secrets in repo, no plain-text keys, auth preserved.

### Phase 12 — Regression Test
Run full Python test suite and TypeScript build.

### Phase 13 — Docs
Update CURRENT_STATE.md, write AGENT_HANDOFF.md.

### Phase 14 — Release Readiness Checkpoint
Pre-deploy checklist: build, test, env, backup, rollback plan.

---

## What Can Proceed Without Production DB

- [x] Phase 12 (partial): Python tests 176/176 pass, TypeScript 0 errors, Vite build OK
- [ ] Phase 7 (partial): `Paralife-AI-Production/source/data/uploads/` is readable — files can be reviewed
- [ ] Phase 13: CURRENT_STATE.md updated; AGENT_HANDOFF.md not yet written

---

## Non-Goals

- Do not copy Finance tables from production
- Do not deploy or merge to main
- Do not delete the `Paralife-AI-Production/` folder
