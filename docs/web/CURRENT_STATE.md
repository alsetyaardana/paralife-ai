# Web Client - Current State

Last verified: 2026-07-22 Ardspace Project module and route-aware page-title regressions.

Status: React/Vite is the only active Web UI. Login is React, the backend has no Jinja dependency or templates, `/notes` returns 410, and authenticated API routes are the only application data surface.

## Active workflows

- Login, safe protected deep links, logout, bootstrap, and session-expiry handling.
- Dashboard/Command Day and Quick Capture.
- Workspace and Ardspace Overview, Projects, unified Task & Activity, Matrix, Timebox, and Report/bulk archive.
- Task/Activity lifecycle: `todo`, `pending`, `doing`, `deferred`, `done`, `archived`, with `completed_at` preserved through archive.
- Areas, Routines, Playbooks, Focus, Search, Ardnotes (Notes + Blog), Workknowledge, Tools, Settings, Backup, and Ardfinance.
- Task/Activity forms support duplicate-submit protection, Save, Save & Close, recoverable errors, and unsaved-change confirmation.
- The unified item page keeps search/type/status/status-group/project/date/overdue/page state in the URL. Filter changes reset to page 1; pagination pushes history and stale responses cannot replace the latest request.
- Workspace and Ardspace navigation links are generated from the active module base. Task Project lookups use that same module, and the backend rejects a Project whose module conflicts with the Task request.
- Project creation inherits the active Workspace/Ardspace route module; Project edit preserves the stored module, and the backend rejects attempts to move an existing Project between modules.
- Task derives module from its required Project. Projectless Tasks are unsupported by the schema/API; Activity owns its module directly and has no Project relation.
- Task has an optional nullable `outcome` field (Hasil), mirroring Activity's outcome semantics (final result/deliverable, distinct from `notes` which covers process/context). It survives done/archived transitions, appears in Task detail, Workspace Report (`outcome_preview`, previously always `NULL` for Task), and Global Search (title/notes/outcome).
- Timebox's Backlog is two independent sections — "Task Belum Dijadwalkan" and "Activity Belum Dijadwalkan" — each fetching its own todo+doing items with no `timebox_date`, excluding done/archived. Loading/error/empty states are independent per section.
- Archived items are deliberately absent from the default active list. The default status filter option is labeled "Semua aktif" (not "Semua status") to make this explicit; `status=archived` reveals them via "Diarsipkan", and an unfiltered empty state provides a direct "Tampilkan Diarsipkan" action.
- The shared Task/Activity `EditModal` uses 96vw × 94vh on desktop with no narrow max-width cap and 100vw × 100vh on mobile.
- Existing Task/Activity attachments are managed inside the editor using the authenticated attachment API. New-item attachment controls activate only after the first successful Save supplies an entity ID; attachment refreshes do not remount or discard the form.
- Relation comboboxes load paginated options on demand and support clearing where the domain permits it. They open on mouse interaction (or ArrowDown/Enter), not on a bare `focus` event, so a wrapping modal's initial autofocus never clears an already-hydrated selection (e.g. Task's Project field on Edit).
- Search includes completed and archived items by default; its toggles are independent and URL-backed. Note results carry `content_kind` (`notes`/`blog`) and route to the corresponding Notes or Blog detail page, labeled "Catatan" or "Artikel".
- Browser titles use the shared `usePageTitle`/`PageTitle` mechanism. Ardnotes child routes include their workflow context (`Notes — Ardnotes — Paralife`, `Blog — Ardnotes — Paralife`, create/detail equivalents); Workbook, Settings, and Tools use `<Route> — Paralife`. Client navigation, refresh, and browser history replace rather than retain the previous route title.

## Security boundary

- All application data APIs require a session; mutations require CSRF.
- Public Notes and public attachment delivery are absent.
- Attachment list/preview/download require authentication; upload/delete additionally require CSRF. Delete requires an explicit editor confirmation.
- Notes -> Blog publishing uses a native GitHub Contents API publish (no n8n); it is authenticated and CSRF protected, the GitHub token is server-side config only (never returned to the UI), logs exclude upstream response bodies, and client errors use sanitized messages.
- This is a single-owner vault. Domain rows are not scoped by user id, so accounts are not tenant boundaries.

## Verified source map

- Routing: `web/src/App.tsx`.
- Session: `web/src/session/SessionContext.tsx`, `web/src/session/safeRedirect.ts`.
- API client: `web/src/api/client.ts`.
- Workspace/Ardspace: `web/src/pages/workspace/`.
- Module-scoped layout: `web/src/pages/workspace/WorkspaceModuleLayout.tsx`.
- Unified URL query state: `web/src/pages/workspace/items/workspaceItemsQuery.ts`.
- In-editor attachments: `web/src/components/AttachmentPanel/`.
- Ardfinance: `web/src/pages/finance/`.
- Ardnotes: `web/src/pages/ardnotes/`. Shared classification helper: `web/src/pages/ardnotes/notesShared.ts`.
- Backend SPA/auth boundary: `backend/app/main.py`.

## Known limitations

- Finance Reports is a placeholder route.
- No offline/PWA support.
- Cross-entity search aggregation is in-memory and intended for a personal dataset.
- A Task cannot be created without a Project. Use Activity for a projectless execution item.
- Notes and Blog are one backend `Note` entity split into two workflows by `entry_type`: Notes group (`diary`, `journal`, `insight`, `technical`) is internal-only; Blog group (`draft_blog`, `public_blog`) is publication-oriented. Routes are `/app/ardnotes/notes` and `/app/ardnotes/blog` (old `/app/ardnotes` and `/app/ardnotes/{id}` deep links redirect to the correct one based on the record's entry_type). The Notes form never shows slug/status/visibility/publish controls; only the Blog form does. "Jadikan Artikel" (`POST /api/notes/{id}/make-blog`) converts a Note to `draft_blog` in place — same record id, no duplication, never auto-published; the client navigates to the resulting `/app/ardnotes/blog/{id}` with `replace` using the conversion response as the source of truth (not a subsequent refetch), and `NoteDetail` refetches whenever `noteId` or the route's `notes`/`blog` mode changes so a stale cached record can never cause the canonical-route self-correction to bounce back to the wrong workflow. Backend publish endpoints (`publish`/`unpublish`/`publish-images`/`publish-content`) reject the Notes group with HTTP 400 before any GitHub API call; `POST`/`PUT /api/notes` also reject a Notes-group payload that tries to set `status=published` or `visibility=public`. There is no public Notes route or stored external published URL — `NoteDetail` shows publish status via the `status`/`published_at` fields only.
- **`entry_type` is not a publication-state field.** It only selects the content family (Notes vs. Blog). Whether an entry is published is determined solely by `status` + `visibility` + `published_at`. `draft_blog` with `status=published` is a valid, expected combination — production has Blog posts recorded this way, and they are intentionally not migrated or reclassified to `public_blog`. `public_blog` remains supported for backward compatibility but must not be treated as the sole indicator that an article is published; check `status`/`visibility`/`published_at` instead. Publish/unpublish never change `entry_type`.
- Browser/device verification is dated evidence recorded in [PATCH_NOTES.md](../repository/PATCH_NOTES.md); automated commands should be rerun for each change.

See [WEB_ARCHITECTURE.md](WEB_ARCHITECTURE.md) for architecture and the root [README](../../README.md) for commands.
