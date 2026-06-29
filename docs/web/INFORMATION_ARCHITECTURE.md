# Web Information Architecture

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: Ready for Owner IA Review

---

## 1. Source of Truth

This IA follows:

- `CLAUDE.md`: Web is the full-management client; Android is the daily execution client.
- `docs/web/CURRENT_STATE.md`: current Web is a vanilla JS/Jinja monolith with no router or build step.
- `docs/web/REDESIGN_SCOPE.md`: React + Vite + TypeScript is final; Public Notes routes are preserved.
- `docs/web/WEB_ARCHITECTURE.md`: existing backend auth, CSRF, API, public note routes, and feature routers remain source of truth.
- `docs/finance/*`: Finance domain and API contracts are finalized for Accounts, FinanceCategories, Transactions, and ImportBatches.

Non-goals for this step:

- No React app creation.
- No backend changes.
- No Stitch design or visual prompt.
- No Finance implementation.
- No Android changes.

---

## 2. IA Principles

1. Web is a desktop-first management client for structure, reporting, history, configuration, bulk operations, Finance, and data administration.
2. Android remains the daily execution client for today planning, quick completion, routines, focus, and lightweight capture/search.
3. Web must not copy Android screen structure. Shared entities keep the same domain meaning, but interaction models differ by client role.
4. Finance is a native primary area of Paralife, placed beside Workspace, Ardspace, Ardnotes, Areas, and Worknowledge.
5. Global utilities are accessible from the shell, not promoted into full primary sections unless they need management depth.
6. Public Notes routes stay outside the React app scope and remain accessible as public server-rendered routes.

---

## 3. Sitemap

```text
/
  Dashboard

/workspace
  Overview
  Projects
    Project detail
    Task detail
  Tasks
  Activities
  Matrix
  Timebox
  Reports

/ardspace
  Overview
  Projects
    Project detail
    Task detail
  Activities
  Matrix
  Timebox

/finance
  Overview
  Accounts
    Account detail
  Transactions
    Transaction detail
  Reimbursements
  Categories
  Import
    Import preview
  Import History
    Import batch detail
  Reports

/ardnotes
  Notes
    Note editor
  Blog
    Blog editor
  Categories

/areas-routines
  Areas
    Area detail
  Routines
    Routine detail
  Playbooks
    Playbook detail

/worknowledge
  Library
    Asset detail
  Collections

/tools

/settings
  Profile
  AI
  Integrations
  Appearance
  Data Admin
    Backup
    Export

/notes/{slug}
/notes
```

Public routes:

- `/notes/{slug}` remains the public single-note route.
- `/notes` remains the public notes listing route.
- Public note routes are not part of the authenticated React app navigation.

---

## 4. Global App Shell

### 4.1 Shared Layout Regions

The authenticated Web app uses a consistent shell:

| Region | Purpose | Behavior |
|---|---|---|
| Sidebar | Primary module navigation plus secondary utility access | Persistent on desktop, collapsible on smaller screens |
| Header | Current page context, global search, quick capture, status, profile | Sticky within app shell |
| Breadcrumb | Location inside module hierarchy | Shown below or inside header on detail/edit pages |
| Content area | Module pages, lists, detail pages, reports | Desktop-first layouts with dense tables/lists where useful |
| Right panel | Optional contextual details, activity preview, filters, or quick capture | Used only when it reduces navigation cost |
| Modal layer | Short forms, confirmations, quick capture, focused edits | Never used for deep management workflows |
| Toast/status layer | Save results, validation feedback, background operation status | Non-blocking except destructive confirmations |

### 4.2 Header

Header contains:

- Page title and compact context subtitle.
- Breadcrumb on nested pages.
- Global search input.
- Quick Capture button.
- Notification/system status area.
- Profile/settings menu.

Header does not duplicate sidebar navigation.

### 4.3 Global Search

Global Search is a header utility, not a primary page.

Expected behavior:

- Opens a command-search overlay or expanded search panel.
- Searches across Workspace, Ardspace, Ardnotes, Worknowledge, Areas/Routines, Tools, and eventually Finance where applicable.
- Supports keyboard-first result selection.
- Result selection deep-links to the relevant detail page.
- Advanced search page may be added later if search results need filters, but it is not primary navigation.

### 4.4 Quick Capture

Quick Capture is a global modal or side panel.

Expected behavior:

- Accessible from any authenticated page.
- Accepts free text and supported upload input if retained from current Web behavior.
- Routes captured output into Workspace, Ardspace, Ardnotes, or other supported domains.
- Keeps the Web role lightweight: capture is useful globally, but Android remains the primary daily capture client.

### 4.5 Notification / System Status Area

This area is for:

- Save/import/export completion.
- Background import status.
- API/auth/session warnings.
- Data backup/export status.
- Non-destructive system messages.

It is not a social notification center.

### 4.6 Profile / Settings Access

Profile menu contains:

- Profile.
- Settings.
- Data Admin shortcut.
- Logout.

AI provider configuration and backup/export are reached through Settings, not separate primary sections.

---

## 5. Navigation Hierarchy

### 5.1 Primary Sidebar Navigation

1. Dashboard
2. Workspace
3. Ardspace
4. Finance
5. Ardnotes
6. Areas & Routines
7. Worknowledge

### 5.2 Secondary Utilities

Secondary utilities are available from header, footer/sidebar utility group, or profile/settings:

| Utility | Placement | Disposition |
|---|---|---|
| Search | Header utility | Global overlay/panel |
| Quick Capture | Header action | Global modal/side panel |
| Tools | Secondary sidebar utility | Dedicated management page |
| Settings | Profile/sidebar utility | Dedicated settings area |
| Backup / Data Admin | Settings > Data Admin | Dedicated settings subpage |

### 5.3 Removed from Primary Navigation

| Existing feature | Final disposition |
|---|---|
| Command Day | Reworked as Dashboard read-only summary |
| Focus Timer | Removed from primary navigation; focus history may appear in reporting later |
| Quick Capture | Global modal/panel |
| Global Search | Header utility |
| AI settings | Consolidated into Settings > AI |
| Backup | Moved to Settings > Data Admin |
| Public Notes | Preserved as public routes outside authenticated app shell |

---

## 6. Route Proposal

Routes are proposed for the future React Router layer. They do not require backend changes in this step.

| Route | Page | Notes |
|---|---|---|
| `/` | Dashboard | Read-only management overview |
| `/workspace` | Workspace overview | Work management landing |
| `/workspace/projects` | Project list | Filterable, bulk-capable |
| `/workspace/projects/new` | Create project | Dedicated page for richer setup |
| `/workspace/projects/:projectId` | Project detail | Dedicated page |
| `/workspace/projects/:projectId/edit` | Edit project | Dedicated page or drawer depending final complexity |
| `/workspace/tasks` | Task list | Cross-project task management |
| `/workspace/tasks/new` | Create task | Modal from list/detail, route optional |
| `/workspace/tasks/:taskId` | Task detail | Dedicated page or side panel from project detail |
| `/workspace/activities` | Activity list | Filterable management list |
| `/workspace/matrix` | Matrix | Eisenhower planning view |
| `/workspace/timebox` | Timebox | Planning view, not mobile execution clone |
| `/workspace/reports` | Reports | History and productivity reporting |
| `/ardspace` | Ardspace overview | Personal management landing |
| `/ardspace/projects` | Personal project list | Same structure as Workspace, personal scope |
| `/ardspace/projects/new` | Create personal project | Dedicated page |
| `/ardspace/projects/:projectId` | Personal project detail | Dedicated page |
| `/ardspace/tasks` | Personal task list | Cross-project list |
| `/ardspace/activities` | Personal activity list | Filterable management list |
| `/ardspace/matrix` | Personal matrix | Planning view |
| `/ardspace/timebox` | Personal timebox | Planning view |
| `/finance` | Finance overview | Native primary module landing |
| `/finance/accounts` | Accounts | Account management |
| `/finance/accounts/:accountId` | Account detail | Dedicated page |
| `/finance/transactions` | Transactions | Main ledger |
| `/finance/transactions/new` | Create transaction | Modal/drawer with route support |
| `/finance/transactions/:transactionId` | Transaction detail | Dedicated page or side panel |
| `/finance/reimbursements` | Reimbursements | Pending and reimbursed tracking |
| `/finance/categories` | Categories | Finance category management |
| `/finance/import` | Import | Two-step preview/commit flow |
| `/finance/import/preview` | Import preview | Dedicated transient flow page |
| `/finance/import-history` | Import History | Import batch audit list |
| `/finance/import-history/:batchId` | Import batch detail | Dedicated page |
| `/finance/reports` | Reports placeholder | Planned reporting surface |
| `/ardnotes` | Notes list/editor | Desktop editor surface |
| `/ardnotes/notes/:noteId` | Note editor/detail | Dedicated editor route |
| `/ardnotes/blog` | Blog list | Authenticated blog management |
| `/ardnotes/blog/:noteId` | Blog editor/detail | Dedicated editor route |
| `/ardnotes/categories` | Note categories | Management page or settings tab |
| `/areas-routines` | Areas overview | Management landing |
| `/areas-routines/areas` | Area list | Area management |
| `/areas-routines/areas/:areaId` | Area detail | Routines/playbooks for area |
| `/areas-routines/routines` | Routine list | Full routine management |
| `/areas-routines/routines/:routineId` | Routine detail | Dedicated page |
| `/areas-routines/playbooks` | Playbook list | Full playbook management |
| `/areas-routines/playbooks/:playbookId` | Playbook detail | Dedicated page |
| `/worknowledge` | Asset library | Library landing |
| `/worknowledge/assets/:assetId` | Asset detail | Dedicated page or side panel |
| `/worknowledge/collections` | Collections | Placeholder for grouping |
| `/tools` | Tools | Shortcut management |
| `/settings` | Settings overview | Configuration landing |
| `/settings/profile` | Profile | User/account preferences |
| `/settings/ai` | AI settings | Consolidated AI provider settings |
| `/settings/integrations` | Integrations | Blog webhook and future integrations |
| `/settings/appearance` | Appearance | Theme/display preferences |
| `/settings/data-admin` | Data Admin | Backup/export/admin |
| `/settings/data-admin/backup` | Backup | Existing backup moved here |

---

## 7. Page Inventory and Decisions

### 7.1 Dashboard

Main page:

- `/`

Purpose:

- Read-only Web summary across Command Day, workload, recent changes, upcoming deadlines, finance snapshot, notes drafts, and system status.

Page vs modal:

- Dashboard itself is a page.
- Quick actions open global Quick Capture or route to module create pages.

Tabs/sub-navigation:

- None initially.

Filters:

- Date range selector for summary cards.
- Module scope filter may be added later.

Bulk actions:

- None.

States:

- Empty: show first-use summaries and module entry points.
- Loading: skeleton summary cards and lists.
- Error: partial module error cards, not a full app failure when possible.

Decision:

- Command Day becomes a read-only dashboard summary, not a desktop execution surface.

### 7.2 Workspace

Main pages:

- Overview, Projects, Tasks, Activities, Matrix, Timebox, Reports.

Detail pages:

- Project detail is dedicated.
- Task detail can be side panel from project context and dedicated route from global lists.
- Activity detail can be side panel or dedicated route depending data depth.

Create/edit flow:

- Project create/edit: dedicated page for deep fields, category, deadline, status, and planning.
- Task/activity create: modal/drawer for quick add; dedicated route allowed for direct links.

Tabs/sub-navigation:

- Module tabs: Overview, Projects, Tasks, Activities, Matrix, Timebox, Reports.
- Project detail tabs: Overview, Tasks, Activity, Attachments, History.

Filters:

- Category, status, quadrant, activity type, deadline/date range, search text.

Bulk actions:

- Change status, move category/project, update quadrant, archive/delete, export selected.

States:

- Empty: project/task setup prompts.
- Loading: table/list skeletons.
- Error: retryable API error with preserved filters.

### 7.3 Ardspace

Main pages:

- Overview, Projects, Tasks, Activities, Matrix, Timebox.

Detail pages:

- Personal project detail.
- Task/activity detail follows Workspace patterns with personal scope.

Create/edit flow:

- Same interaction model as Workspace, but copy and defaults should reflect personal planning.

Tabs/sub-navigation:

- Overview, Projects, Tasks, Activities, Matrix, Timebox.

Filters:

- Category, status, quadrant, activity type, date range, search text.

Bulk actions:

- Same as Workspace where supported by backend/domain.

States:

- Same as Workspace, scoped to personal data.

Decision:

- Ardspace is not nested under Workspace. It remains a peer primary module because Work and Personal stay connected but distinguishable.

### 7.4 Finance

Main pages:

- Overview, Accounts, Transactions, Reimbursements, Categories, Import, Import History, Reports.

Detail pages:

- Account detail.
- Transaction detail.
- Import batch detail.

Create/edit flow:

- Account create/edit: modal for MVP.
- Transaction create/edit: drawer or modal with route support; transfer creation must clearly create two linked legs.
- Category create/edit: inline table row or modal.
- Import: dedicated multi-step page because preview/commit has audit and owner-review requirements.

Tabs/sub-navigation:

- Finance module tabs: Overview, Accounts, Transactions, Reimbursements, Categories, Import, Import History, Reports.
- Account detail tabs: Summary, Transactions, Reimbursements, Adjustments.
- Transaction detail may show linked transaction or reimbursement relationship inline.

Filters:

- Account, direction, purpose, status, category, date range, amount range, counterparty/search text.

Bulk actions:

- Transactions: categorize, status update where allowed, export selected.
- Categories: reorder/archive.
- Import preview: select/skip rows, edit status/category before commit.

States:

- Empty: create first account before transactions/import.
- Loading: summary cards and ledger skeletons.
- Error: validation-focused errors for money fields, status transitions, duplicate import rows, and linked transactions.

Finance-specific IA decisions:

- Finance is a primary sidebar item, not a tool or settings page.
- Dashboard Finance uses an empty/placeholder state until the Finance backend is available; no dummy or fake finance data is allowed.
- Account detail remains a dedicated page; account create/edit uses modal flow for MVP.
- Reports exists as a placeholder route because reports are Web-only but outside current implementation scope.
- Reimbursements is a first-class page because pending receivables are explicitly part of the finalized domain.
- Import History is separate from Import because ImportBatch is a permanent audit log.
- Finance is lazy-loaded outside `/api/bootstrap`, following the M13 decision.

### 7.5 Ardnotes

Main pages:

- Notes, Blog, Categories.

Detail pages:

- Note editor/detail.
- Blog draft/editor/detail.

Create/edit flow:

- Note/blog create opens directly into the editor route.
- Small metadata edits can use panels.
- Publish/unpublish flows use confirmation modals because they affect public routes/integrations.

Tabs/sub-navigation:

- Notes, Blog, Categories.
- Editor regions: content, metadata, publish/status, attachments if supported.

Filters:

- Category, entry type, status, visibility, date range, search text.

Bulk actions:

- Change category/status, archive/delete, export selected.

States:

- Empty: first note/blog draft entry point.
- Loading: list and editor skeletons.
- Error: preserve unsaved editor content on recoverable errors.

Decision:

- Public Notes routes remain server/public routes and are not replaced by authenticated app routes.

### 7.6 Areas & Routines

Main pages:

- Areas, Routines, Playbooks.

Detail pages:

- Area detail with linked routines/playbooks.
- Routine detail.
- Playbook detail.

Create/edit flow:

- Area create/edit: modal or dedicated page depending complexity.
- Routine create/edit: dedicated form or drawer because cadence/checklist fields need readable layout.
- Playbook create/edit: dedicated page for checklist and trigger context.

Tabs/sub-navigation:

- Areas, Routines, Playbooks.
- Area detail tabs: Overview, Routines, Playbooks, Logs.

Filters:

- Module, status, cadence, area, day, search text.

Bulk actions:

- Reorder, archive, move routines/playbooks to area, update status.

States:

- Empty: create first area.
- Loading: list skeletons.
- Error: validation and retry states.

Decision:

- This module is management-first on Web; daily check-in remains Android-primary.

### 7.7 Worknowledge

Main pages:

- Library, Collections.

Detail pages:

- Asset detail.

Create/edit flow:

- Upload/create asset: modal or drawer.
- Asset detail/edit: dedicated route or side panel depending preview requirements.

Tabs/sub-navigation:

- Library, Collections.
- Asset detail tabs: Overview, Preview, Relations, Metadata.

Filters:

- Asset type, category, related module, related project, status/tags, search text.

Bulk actions:

- Download, retag, move collection, relate to module/project, archive/delete.

States:

- Empty: upload/add first asset.
- Loading: grid/table skeleton.
- Error: upload/preview/download-specific errors.

### 7.8 Tools

Main page:

- `/tools`

Purpose:

- Manage external shortcuts used from desktop.

Page vs modal:

- Tools list is a page.
- Create/edit shortcut is modal.

Tabs/sub-navigation:

- None initially.

Filters:

- Search text.

Bulk actions:

- Reorder/delete selected.

States:

- Empty: create first shortcut.
- Loading/error states standard.

Decision:

- Tools is a secondary sidebar utility, not a primary module and not hidden only inside Settings.

### 7.9 Settings

Main pages:

- Profile, AI, Integrations, Appearance, Data Admin.

Detail pages:

- None initially, except Data Admin may contain Backup/Export subpages.

Create/edit flow:

- Settings use inline forms with explicit save actions.
- Destructive or irreversible actions require confirmation modals.

Tabs/sub-navigation:

- Settings left sub-navigation or tabs.

Filters:

- Not applicable.

Bulk actions:

- Data Admin may support export/delete/archive operations later.

States:

- Loading: form skeletons.
- Error: field-level validation and API error banner.

Decisions:

- AI settings are consolidated here.
- Backup moves to Settings > Data Admin.
- Blog webhook and integration settings live under Integrations.

---

## 8. Page vs Modal Rules

Use dedicated pages for:

- Project detail and deep project editing.
- Account detail.
- Import preview and commit.
- Import batch detail.
- Note/blog editor.
- Area/routine/playbook detail where content is long.
- Reports and analytics.
- Settings categories.

Use modals/drawers for:

- Quick Capture.
- Global Search.
- Short create/edit forms.
- Confirmations.
- Category creation/editing.
- Tool shortcut creation/editing.
- Simple account creation if fields remain minimal.

Avoid modals for:

- Multi-step import.
- Long-form note editing.
- Deep project setup.
- Finance reports.
- Any flow where the Owner must compare many rows or preserve substantial context.

---

## 9. Module Relationships

| Relationship | IA implication |
|---|---|
| Workspace and Ardspace share project/task/activity concepts | Keep parallel IA patterns, but maintain separate primary modules and route namespaces |
| Dashboard reads across modules | Dashboard links into module detail pages but does not replace module management |
| Search spans modules | Results deep-link to canonical module routes |
| Quick Capture creates into modules | Capture is global but ownership lands in the destination module |
| Worknowledge assets relate to Workspace/Ardspace | Asset detail should show related module/project links |
| Ardnotes public blog depends on note data | Authenticated editor remains in Ardnotes; public reading routes remain separate |
| Finance has its own categories and accounts | Do not reuse Workspace/Ardspace categories or make Finance a generic tool |
| Finance import creates transactions/categories | Import preview must expose category/status decisions before commit |
| Settings config affects app-wide behavior | AI, integrations, backup, and data admin sit under Settings |

---

## 10. Desktop-First Behavior

Desktop Web should prioritize:

- Persistent sidebar with clear module names.
- Dense tables for management-heavy lists.
- Split views where they reduce navigation cost.
- Bulk selection and keyboard-friendly actions.
- Persistent filters and sort controls on list pages.
- Deep links for important detail pages.
- Clear breadcrumbs for nested contexts.
- Dedicated pages for complex forms and audit trails.

Desktop should not prioritize:

- Mobile-style bottom navigation.
- Full-screen daily execution flows.
- Timer-first workflows.
- One-tap mobile shortcuts as primary IA.

---

## 11. Responsive Behavior Summary

Responsive behavior is secondary to desktop, but the authenticated Web app should remain usable on tablets and narrow screens.

| Area | Desktop | Narrow/tablet |
|---|---|---|
| Sidebar | Persistent expanded sidebar | Collapsible drawer |
| Header search | Visible input | Icon opens search overlay |
| Quick Capture | Header button opens panel/modal | Floating/header action opens full-screen panel |
| Breadcrumb | Visible on nested pages | Compact breadcrumb or parent link |
| Lists/tables | Dense tables with bulk selection | Stacked rows or horizontally scrollable tables |
| Detail pages | Split panels where useful | Single-column page |
| Filters | Inline filter bar and saved views later | Collapsible filter sheet |
| Modals | Center modal or right drawer | Full-screen modal/panel |
| Bulk actions | Toolbar above table | Bottom action bar after selection |

No Android client behavior should be inferred from responsive Web behavior.

---

## 12. Existing Web Feature Disposition

| Existing Web feature | Final disposition |
|---|---|
| Command Day | Read-only Dashboard summary |
| Focus Timer | Remove from primary navigation; FocusSession history is deferred to future cross-domain Insights/Activity reporting |
| Quick Capture | Global modal/panel |
| Global Search | Header utility as global overlay/panel; dedicated advanced results page is deferred |
| AI settings | Settings > AI |
| Backup | Settings > Data Admin |
| Public Notes routes | Preserve as-is |
| Tools | Secondary sidebar utility page |
| Workspace | Primary module, management depth |
| Ardspace | Primary module, management depth |
| Ardnotes | Primary module, desktop editor/blog management |
| Areas & Routines | Primary module, management depth |
| Worknowledge | Primary module, asset management |
| Finance | New primary native module |

---

## 13. Final Owner Decisions

| Decision area | Final decision |
|---|---|
| Dashboard Finance | Show empty/placeholder state until the Finance backend is available. Do not use dummy or fake finance data. |
| Tools | Show Tools as a secondary sidebar utility. It is not a primary module and not hidden only inside Settings. |
| Account create/edit | Use modal create/edit for MVP. Account detail remains a dedicated page. `/finance/accounts/new` is not part of the route proposal. |
| Global Search | Start as a global overlay/panel. A dedicated advanced results page is deferred. |
| FocusSession history | Defer to future cross-domain Insights/Activity reporting. Do not place it specifically under Workspace and do not return Focus Timer to primary navigation. |

## 14. Open Owner Decisions

No open Owner IA decisions remain for M14 Step 1.

---

## 15. IA Status

This IA is ready for M14 Step 2. It defines navigation, hierarchy, route proposal, page/modal decisions, shared layout regions, module relationships, desktop-first behavior, responsive behavior, and final Owner IA decisions.
