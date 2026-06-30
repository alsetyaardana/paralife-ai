# Web Redesign Scope

Audit date: 2026-06-29
Last updated: 2026-06-29 (M13 framework decision applied)
Branch target: feature/web-redesign-prep (from feature/android-stabilization @ 206ccab)
Status: **Pre-planning — no redesign work started**

---

## Framework Decision: React + Vite + TypeScript

**This decision is final. Do not reopen.**

The Web redesign will use **React + Vite + TypeScript**. This was decided by the Owner in M13 planning.

Implications:
- The current vanilla JS monolith (`app-v1.2.js`) will be replaced by a React application.
- Vite is the build tool. TypeScript is required for all new Web client code.
- The Finance module (M13) will be the first section built in this stack.
- Existing backend APIs and auth (session cookie + CSRF) are unchanged — the React client consumes the same endpoints.
- The `/notes` public blog routes are preserved as-is and are outside the React app scope.

---

## 1. Framing

The Web client is the **full-management client** for Paralife. Its role per CLAUDE.md:

> Deep project and task management, Workspace structure, Reporting and history, Configuration, Bulk operations, Finance, Data administration.

Android is the **daily execution client**. Web should complement Android, not copy it.

The current Web client is a 3 469-line vanilla JS monolith with no build pipeline. A redesign must decide:
1. Whether to migrate to a proper frontend framework (React, Vue, Svelte)
2. Which sections to keep, rework, or replace
3. Which sections are Web-only (management) vs. shared with Android scope (daily execution)

**This document does not decide the framework.** That is an Owner decision (marked below). It maps the current sections and recommends disposition.

---

## 2. Page / Section Inventory

### 2.1 Login Page

**File**: `backend/app/templates/login.html`
**Current**: Server-rendered Jinja2 form, POST to `/login`.
**Disposition**: **Keep / minor rework**
**Rationale**: Auth is already clean (argon2, rate limiting, httpOnly cookie). Login page needs visual polish for the redesign but no structural change. The `/api/login` JSON endpoint is already available for SPA login flow if needed.

---

### 2.2 Command Day

**Section key**: `command`
**Current**: Daily planner — scheduled timebox items, load summary, routine status, deferred items, Command Day plan (AI).
**Android overlap**: HIGH — Android "Today" / command-day screen covers this exact scope.
**Disposition**: **Rework as lightweight read-only summary / Web-only overview**
**Rationale**: The primary audience for Command Day is Android (on-the-go execution). Web's role here is reporting and review, not execution. On a redesign, Command Day on Web should show a read-only daily summary or timeline view — not a full replica of Android's execution UI.

**Owner decision required**: Should Command Day be removed from Web entirely, or remain as a read-only view?

---

### 2.3 Focus Timer

**Section key**: `focus`
**Current**: Pomodoro-style focus timer with entity linking (task/activity), session log.
**Android overlap**: HIGH — Android has a Focus screen with identical functionality.
**Disposition**: **Remove or defer to later milestone**
**Rationale**: Focus is a physical/mobile-first interaction. A desktop focus timer is secondary. The session data (FocusSession model) is shared — Web can show focus history in a reporting view without replicating the timer UI.

**Owner decision required**: Remove from Web redesign scope, or keep as a desktop focus mode?

---

### 2.4 Area & Routine (Areas section)

**Section key**: `areas`
**Current**: Area/Routine/Playbook management — create/edit areas, routines, playbooks, view routine streak/logs.
**Android overlap**: PARTIAL — Android reads routines for daily check-in but does not offer full Area/Playbook management.
**Disposition**: **Keep — rework for management depth**
**Rationale**: This is a management function. Setting up areas, defining routines, creating playbooks is a Web-first workflow. Android handles daily routine check-in. Web redesign should add bulk management, drag-to-reorder, and Playbook detail view.

---

### 2.5 Workspace

**Section key**: `workspace`
**Current**: Work module — Category management, Project/Task CRUD, Activity CRUD, Matrix view, Timebox view, Reporting.
**Android overlap**: PARTIAL — Android shows workspace tasks/activities in Today and List but focuses on execution.
**Disposition**: **Keep — rework for management depth**
**Rationale**: This is Web's core management surface. Redesign should improve:
- Project detail page (dedicated view, not a modal)
- Task list with bulk operations
- Better reporting/filtering
- Proper pagination as data grows

Sub-views to carry forward: overview, list, matrix, timebox, report. These are all management-appropriate.

---

### 2.6 Worknowledge (Work Assets)

**Section key**: `worknowledge`
**Current**: File/document library — deck, datasheet, document, image, link. Search, download, preview.
**Android overlap**: LOW — Android has no Work Assets screen.
**Disposition**: **Keep — rework**
**Rationale**: Pure Web-only management feature. Asset library management is desktop-first. Redesign should add folder/collection grouping, better search with filters, and bulk operations.

---

### 2.7 Ardspace

**Section key**: `ardspace`
**Current**: Personal module — Project/Activity CRUD (personal scope), Matrix, Timebox, Overview.
**Android overlap**: PARTIAL — Android shows ardspace tasks in Today and List.
**Disposition**: **Keep — rework for management depth**
**Rationale**: Same disposition as Workspace. Personal project management is appropriate on Web. Daily execution stays on Android.

---

### 2.8 Ardnotes

**Section key**: `ardnotes`
**Current**: Notes and blog drafts — markdown editor, note list sidebar, blog publish flow.
**Android overlap**: LOW — Android has no dedicated Notes editing screen (capture only).
**Disposition**: **Keep — rework**
**Rationale**: Long-form note editing and blog management is a desktop-first workflow. Redesign should improve the editor (consider CodeMirror or similar), add note category management inline, and separate Notes from Blog more clearly.

---

### 2.9 Global Search

**Section key**: `search`
**Current**: Full-text search across projects, tasks, activities, notes, assets, routines.
**Android overlap**: HIGH — Android has a dedicated Search screen.
**Disposition**: **Keep — rework as Web-style (persistent search bar, not a dedicated section)**
**Rationale**: Global search is essential on both platforms. On Web, it should be a header search bar rather than a full-page section. Current mobile bottom nav default to Search; Web redesign should treat it as a utility, not a primary page.

---

### 2.10 Quick Capture

**Section key**: `capture`
**Current**: AI-assisted capture from free text or .txt/.md file; voice input option; routes to workspace/ardspace/notes.
**Android overlap**: HIGH — Android has a dedicated Quick Capture screen.
**Disposition**: **Keep as Web utility — rework as a modal or sidebar panel, not a full page**
**Rationale**: Quick Capture is Android-primary. On Web, it should be accessible from anywhere (keyboard shortcut or header button) as a floating panel. Not warranting a full page section on desktop.

**Owner decision required**: Is AI Quick Capture needed on Web, or is it Android-only?

---

### 2.11 Tools

**Section key**: `tools`
**Current**: Tool shortcut links — title, icon, URL, sort order. Quick launcher for external tools.
**Android overlap**: LOW — Android has a "More" / Tools section but it is secondary.
**Disposition**: **Keep — minor rework**
**Rationale**: Tool shortcuts are useful on desktop (where you have a browser). Low complexity. Redesign should integrate into a sidebar or settings area rather than a primary nav section.

---

### 2.12 Settings

**Section key**: `settings`
**Current**: AI provider configuration (DeepSeek, Gemini, ChatGPT, Custom), blog webhook URL, logout.
**Android overlap**: LOW — Android reads AI settings but does not configure them.
**Disposition**: **Keep — rework**
**Rationale**: Configuration is a Web-first workflow. Redesign should expand Settings to cover: user account, notification preferences, integration settings, and data admin. Current Settings is AI-only.

---

### 2.13 Backup

**Section key**: `backup`
**Current**: Download full ZIP backup or JSON export.
**Android overlap**: NONE.
**Disposition**: **Keep — move to Settings / Admin section**
**Rationale**: Backup is a management operation. Fold into a "Data & Admin" section under Settings rather than a standalone nav item.

---

### 2.14 AI (Legacy Block)

**Section key**: `ai` (accessible but not in sidebar nav)
**Current**: Legacy AI settings form — near-duplicate of Settings AI config block.
**Android overlap**: NONE.
**Disposition**: **Remove — consolidate into Settings**
**Rationale**: The `renderAI()` function is a legacy block. `renderSettings()` has superseded it with a more complete AI config UI. The `ai` section should be removed from the routing table and JS.

---

## 3. New Sections (M12 scope)

### 3.1 Finance (Ardfinance)

**Status**: Not started. Router stub only.
**Disposition**: **New — build for Web redesign**
**Scope**: Account management, Category management, Transaction log, Transfer recording, Monthly/period summary, Reports, Import.
**Web-only scope**: Full Finance management (accounts, categories, import, reports) is Web-first. Android gets lightweight summary and transaction entry.

See `docs/finance/FINANCE_DISCOVERY.md` for domain model and gap analysis.

---

## 4. Web-Only vs. Android Scope Matrix

| Section | Web Role | Android Role | Verdict |
|---|---|---|---|
| Command Day | Read-only summary | Primary execution | Web: summary only |
| Focus Timer | Optional desktop mode | Primary execution | Web: consider removing |
| Area & Routine | Full management | Daily check-in | Web: management |
| Workspace | Full management | Task execution | Web: management |
| Worknowledge | Primary | Not present | Web: primary |
| Ardspace | Full management | Task execution | Web: management |
| Ardnotes | Primary (editor) | Capture only | Web: primary |
| Global Search | Secondary (header) | Primary screen | Web: utility |
| Quick Capture | Secondary (panel) | Primary screen | Web: utility |
| Tools | Primary | Secondary | Web: primary |
| Settings | Primary | Read API key only | Web: primary |
| Backup | Primary | Not present | Web: primary |
| Finance | Primary (full CRUD) | Summary + entry | Web: primary |

---

## 5. Proposed Navigation Structure (Post-Redesign)

This is a recommendation pending Owner approval.

**Primary nav (sidebar):**
1. Dashboard / Today Overview (read-only Command Day summary)
2. Workspace (Projects, Tasks, Activities)
3. Ardspace (Personal Projects, Activities)
4. Finance (Ardfinance — new)
5. Ardnotes (Notes + Blog)
6. Areas & Routines
7. Worknowledge

**Secondary nav / utilities:**
- Global Search (header bar)
- Quick Capture (floating button / modal)
- Tools (settings sidebar or dedicated section)
- Settings (AI config, account, integrations, backup, data admin)

**Remove from nav:**
- Focus Timer (defer or remove)
- AI (legacy section — consolidate into Settings)
- Backup (move into Settings > Data Admin)

---

## 6. Framework Decision (Resolved)

**Decision: React + Vite + TypeScript. Final. See top of this document.**

The current Web client is vanilla JS (`app-v1.2.js`). The redesign will replace it with a React + Vite + TypeScript application. No further evaluation of alternative frameworks is needed.

---

## 7. Migration Path

Recommended phased approach (pending Owner approval):

**Phase 1 — Foundation (M12)**
- Set up build pipeline (Vite + TypeScript or chosen framework)
- Extract API client from app-v1.2.js into typed modules
- Port Auth (login page, session handling)
- Port Settings + Backup
- Port one primary section (Workspace or Ardspace) as proof of architecture

**Phase 2 — Core sections**
- Port Workspace, Ardspace, Areas, Ardnotes, Worknowledge

**Phase 3 — Finance**
- Build Finance domain (models + API + UI)

**Phase 4 — Polish**
- Remove Android-overlap sections or reduce to summary-only
- Add bulk operations, pagination, deep linking

---

## 8. Open Decisions

| # | Decision | Owner Impact |
|---|---|---|
| 1 | Keep or remove Focus Timer on Web | Scope clarity |
| 2 | Command Day on Web: full vs. read-only vs. remove | Scope clarity |
| 3 | Quick Capture on Web: full page vs. modal panel vs. remove | Scope clarity |
| 4 | Finance scope on Web for M13: full CRUD or MVP subset | M13 planning |
