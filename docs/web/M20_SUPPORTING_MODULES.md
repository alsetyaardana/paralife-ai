# M20 — Supporting Modules React Migration

Completed: 2026-06-30
Branch: feature/web-redesign-prep
Commit: b8b641b

---

## Scope

Migrate six remaining supporting modules from legacy Web to React:
Ardnotes, Worknowledge, Tools, Settings, Quick Capture, Backup/Export.

---

## Backend Additions

| Endpoint | Notes |
|---|---|
| `GET /api/notes` | List notes, filters: entry_type, status, visibility, category_id, q (search) |
| `GET /api/notes/{id}` | Note detail with attachments (preview/download URLs absolute via request base_url) |
| `GET /api/work-assets` | List assets, filters: asset_type, status, related_module, q |
| `GET /api/work-assets/{id}` | Asset detail |
| `GET /api/tools` | List tool shortcuts ordered by sort_order, id |

---

## Frontend — API Clients

| File | API Surface |
|---|---|
| `api/notes.ts` | list, get, create, update, delete, publish, unpublish, preview, listCategories, createCategory |
| `api/worknowledge.ts` | list, get, create (FormData), update, delete |
| `api/tools.ts` | list, create, update, delete |
| `api/settings.ts` | getAI, updateAI, testAI |
| `api/capture.ts` | capture (POST /api/ai/capture), apply (POST /api/ai/apply) |

---

## Frontend — Pages

### Ardnotes (`/app/ardnotes`)
- `ArdnotesLayout` — tab nav (Semua Catatan / Tulis Baru), sets shell title
- `NoteList` — table with debounced search + 3 filters (entry_type, status, visibility)
- `NoteNew` — full-page create form (Markdown textarea, 18 rows)
- `NoteDetail` — view raw/rendered (preview HTML), edit via Drawer, publish/unpublish for Blog types, attachment list with preview/download links
- `NoteForm` — shared create/edit form (category, entry_type, status, visibility, slug, keywords, date, content)

### Worknowledge (`/app/worknowledge`)
- `WorkknowledgePage` — list with debounced search + 3 filters, upload via FormData Drawer
- `WorkAssetDetail` — metadata edit Drawer, file info, description, preview/download links

### Tools (`/app/tools`)
- `ToolsPage` — card grid view, add/edit/delete via Drawer; URL validation (https/http only); safe `window.open` with `noopener,noreferrer`; emoji icon support

### Settings (`/app/settings`)
- `SettingsPage` — AI mode selector, webhook URL, custom API URL, 5 key fields (all masked, no decrypted values shown), clear-key checkboxes, test AI connection, logout
- Security: new key values submitted as plain text in POST body (not URL params), never displayed

### Backup (`/app/backup`)
- `BackupPage` — JSON export and full ZIP backup, both via `fetch()` with blob download; filename from `content-disposition` header; warning label on full backup

### Quick Capture
- `QuickCapture` — modal overlay (not Drawer), triggered by header `+` button
- 5 phases: input → loading → result (review items) → applying → done / error
- Passes text + module to `POST /api/ai/capture`, shows item list, user confirms or revises, then `POST /api/ai/apply`

---

## Shell Changes

- `Header.tsx` — `+` button now opens `QuickCapture` modal (useState `captureOpen`)
- `App.tsx` — All placeholder routes replaced with real components; `Placeholder` import removed

---

## Security Notes

- API keys never displayed decrypted — only masked strings from backend (e.g. `sk-••••1234`)
- URL validation in Tools enforces `https:` or `http:` before opening
- Worknowledge file paths not exposed to UI — only backend-generated preview/download API URLs
- Quick Capture does not invent new AI behavior — delegates entirely to existing `/api/ai/capture` + `/api/ai/apply`

---

## Verification

- CODE VERIFIED: TypeScript 0 errors (noUnusedLocals: true)
- CODE VERIFIED: ESLint 0 errors, 22 pre-existing warnings (react-refresh pattern)
- BUILD VERIFIED: Vite production build passes (418 KB JS, 77 KB CSS)
- AUTOMATED TESTED: Python compileall OK, 176/176 pytest pass

Not verified (requires running server + browser):
- Ardnotes publish/unpublish (requires n8n webhook configured)
- Quick Capture AI flow (requires API key configured)
- Worknowledge file upload (requires local file selection)
- Backup download content validity

---

## Known Limitations

- `notesApi.listCategories()` calls `/api/bootstrap` and picks `note_categories` — no dedicated GET /api/note-categories endpoint exists
- Ardnotes: no attachment upload UI (upload via existing attachment API only, not wired to NoteDetail)
- Worknowledge: cannot replace the file for an existing asset (metadata edit only); re-upload requires delete + create
- Quick Capture: only supports entity types task/activity/project/note (backend constraint)
