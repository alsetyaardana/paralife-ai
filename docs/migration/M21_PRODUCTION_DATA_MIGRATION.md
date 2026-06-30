# M21 — Stabilization, Production Data Migration, and Release Readiness

Status: **MIGRATION COMPLETE — Pending browser smoke test and owner API key setup**
Last assessed: 2026-06-30
Branch: feature/web-redesign-prep

---

## Migration Result

Executed: 2026-06-30
Source: `data-paralife-production/kendali.db` (read-only, production export)
Target: `C:/Users/Admin/Documents/Paralife AI/source/data/paralife-ai.db`

### Reconciliation

| Entity | Migrated |
|---|---|
| categories | 8 (all new) |
| areas | 5 (all new) |
| projects | 17 (all new) |
| tasks | 60 (all new) |
| activities | 667 (all new) |
| routines | 6 (all new) |
| routine_logs | 27 (all new) |
| playbooks | 6 (all new) |
| note_categories | 4 new + 4 reused (names matched) |
| notes | 27 (all new; 1 slug renamed: untitled-note → untitled-note-prod) |
| work_assets | 2 (all new) |
| tool_shortcuts | 1 (all new) |
| attachments | 133 (all new; UUIDs preserved) |
| ai_settings | safe fields only (ai_capture_mode, webhook URLs) |
| files | 135 copied (133 attachments + 2 worknowledge PDFs) |

### Post-migration counts (target DB)

| Table | Count |
|---|---|
| categories | 15 (7 existing + 8 prod) |
| areas | 15 (10 existing + 5 prod) |
| projects | 22 (5 existing + 17 prod) |
| tasks | 90 (30 existing + 60 prod) |
| activities | 719 (52 existing + 667 prod) |
| routines | 16 (10 existing + 6 prod) |
| routine_logs | 30 (3 existing + 27 prod) |
| playbooks | 16 (10 existing + 6 prod) |
| note_categories | 8 (4 reused + 4 new) |
| notes | 41 (14 existing + 27 prod) |
| work_assets | 12 (10 existing + 2 prod) |
| tool_shortcuts | 11 (10 existing + 1 prod) |
| attachments | 143 (10 existing + 133 prod) |
| transactions | 586 (Finance — UNCHANGED) |
| accounts | 3 (Finance — UNCHANGED) |
| finance_categories | 15 (Finance — UNCHANGED) |

### Finance invariant

Pre-migration: 586 txn, SUM(ABS(amount))=42,294,700 — OK
Post-migration: 586 txn, SUM(ABS(amount))=42,294,700 — OK

---

## Migration Decisions

- **Finance**: Production DB had NO Finance tables. Finance source of truth (target DB) was never at risk.
- **User mapping**: Production user `alindra` (id=1) does not exist in target. `uploaded_by=1` mapped to target admin (id=1).
- **AI settings**: Production APP_SECRET_KEY differs → encrypted keys NOT migrated. Owner must re-enter API keys in Settings. Safe fields (webhook URLs, capture mode) were migrated.
- **Sessions**: NOT migrated (excluded by design).
- **focus_sessions**: NOT migrated (table not in production DB).
- **deadline column**: Production `tasks` and `activities` schemas lack `deadline` → inserted as NULL.
- **Slug conflict**: `untitled-note` renamed to `untitled-note-prod` for the production copy.
- **Attachment UUIDs**: No collisions between source and target → UUIDs preserved as-is.
- **Note categories 1-4**: Identical names in both DBs → reused target IDs (no re-insert).

---

## Backup

Pre-migration backups at:
- `scratch/production-migration/kendali.db.backup-pre-m21-20260630_212232`
- `scratch/production-migration/paralife-ai.db.backup-pre-m21-20260630_212232`
- `scratch/production-migration/backup-manifest-20260630_212232.txt`

Rollback:
```
copy scratch/production-migration/paralife-ai.db.backup-pre-m21-20260630_212232
     → C:/Users/Admin/Documents/Paralife AI/source/data/paralife-ai.db
```

---

## Remaining Owner Actions

1. **Start backend** and do browser smoke test (Phases 10–11):
   - Workspace/Ardspace: projects, tasks, activities visible
   - Areas & Routines: areas, routines, playbooks visible
   - Ardnotes: 41 notes visible; attachments accessible
   - Worknowledge: 12 assets visible; PDFs downloadable
   - Tools: 11 shortcuts visible
   - Finance: transactions/accounts unchanged
   - Settings: re-enter API keys (DeepSeek, etc.)

2. **Re-enter API keys** in Settings (encrypted keys were not migrated).

3. **Run tests** (Phase 12): `pytest` backend, `npm run build` frontend.

---

## Non-Goals (still in effect)

- Do not copy Finance tables from production (complete — none existed)
- Do not deploy or merge to main
- Do not delete `data-paralife-production/` folder
- Do not start M22
