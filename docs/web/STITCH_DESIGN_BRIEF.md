# Stitch Design Brief

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: Ready for M14 Step 3A - Stitch Shell Prompt

---

## 1. Source of Truth

This brief prepares the Web visual and UX direction before any prompt is sent to Stitch.

Primary references:

- `docs/web/INFORMATION_ARCHITECTURE.md`
- `docs/web/REDESIGN_SCOPE.md`
- `docs/web/CURRENT_STATE.md`
- `docs/finance/FINANCE_DOMAIN.md`
- `docs/finance/API_CONTRACT.md`

Android Stitch artifacts may inform brand character only. They must not define the Web layout structure because Web is the full-management client and Android is the daily execution client.

Non-goals:

- Do not create final Stitch prompts yet.
- Do not create designs in this step.
- Do not create a React app.
- Do not change backend, database, Finance implementation, Android, or finalized IA.

---

## 2. Product Character

Paralife Web should feel like a personal operating system for structured work and life management.

Core character:

- Structured: clear hierarchy, stable regions, predictable navigation.
- Tactical: built for decisions, review, editing, bulk management, and recovery.
- Clean: low visual noise, strong alignment, deliberate typography.
- Calm: no aggressive color, no loud decoration, no unnecessary motion.
- Adaptive: supports different modules without making each module feel like a separate product.
- Comfortable for long desktop use: readable density, reduced glare, useful whitespace, and strong scan paths.
- Guided by "Rigid Structure. Fluid Execution."

The emotional target is controlled focus: the interface should reduce cognitive load while giving the Owner clear agency over complex personal, work, and finance data.

---

## 3. Visual Direction

The visual direction is a soft pastel productivity workspace: desktop-first, calm, personal, premium, structured, and management-oriented.

It should:

- Feel purpose-built for Paralife, not like a generic admin template.
- Support dense management surfaces without becoming visually crowded.
- Use hierarchy before decoration.
- Feel personal enough for life/finance/notes, but disciplined enough for work/projects/data administration.
- Treat Finance as a native Paralife area beside Workspace, Ardspace, Ardnotes, Areas & Routines, and Worknowledge.
- Use Android Stitch brand cues only as inspiration for tactical calm and clear structure, not for Web layout or a neutral blue-indigo palette.

It should not:

- Look playful, gamified, or consumer-social.
- Look like a children's app.
- Look cold, oversized, or enterprise-dashboard generic.
- Overuse cards, gradients, bokeh, hero layouts, or decorative illustrations.
- Use visual density without clear groupings, table hierarchy, and action priority.
- Create fake metrics or fake product requirements to make screens look fuller.

---

## 4. Final Pastel Color Direction

The final visual identity for M14 Web design exploration is a soft pastel productivity workspace.

Palette inspiration:

| Color | Hex | Intended role |
|---|---|---|
| Pastel blue | `#C8CEEE` | Workspace accent, quiet selected states |
| Soft lilac | `#E8DAF0` | Ardspace accent, soft section backgrounds |
| Light lavender | `#F3E4F5` | Very light surface tint, empty states |
| Blush pink | `#FCDCE1` | Ardnotes accent, gentle highlights |
| Medium lilac | `#D8BEE5` | Badges, selected tabs, secondary accents |
| Periwinkle | `#A7ABDE` | Primary accent and active navigation |

Recommended usage:

| Role | Direction |
|---|---|
| Canvas | Neutral off-white, not a full pastel wash |
| Main surface | White or very light lavender tint |
| Primary accent | Periwinkle |
| Workspace accent | Pastel blue |
| Ardspace accent | Soft lilac |
| Finance accent | Muted sage or blue-lavender that stays harmonious with the pastel system |
| Ardnotes accent | Blush pink or lilac |
| Border | Subtle lavender-gray |
| Primary text | Dark charcoal |
| Secondary text | Muted gray-violet |

Rules:

- Pastel is an accent system, not full-page color flooding.
- Use pastel for active navigation, selected tabs, badges, summary cards, empty states, subtle section backgrounds, and future charts/category accents.
- Do not use pale pastel for primary text or critical labels.
- Maintain safe readable contrast on all tables, forms, ledger rows, buttons, badges, and status labels.
- Semantic colors for success, warning, danger, and info remain available and must stay distinguishable from module accents.
- Primary buttons use a stronger accent than pastel surfaces.
- Tables, forms, and the Finance ledger remain clean and professional.

---

## 5. Design System Direction

### 5.1 Typography Hierarchy

Use Inter as the final font family for M14 Web design exploration. It is suitable for Indonesian and English UI text and supports a disciplined productivity feel.

Recommended hierarchy:

| Level | Use |
|---|---|
| Page title | Current module/page, short and direct |
| Section heading | Major content groups inside a page |
| Table/list heading | Column labels and compact list group labels |
| Body | Row content, descriptions, form helper text |
| Label | Field labels, metadata labels, badges |
| Numeric emphasis | Currency, counts, totals, balances |

Rules:

- Use size, weight, and spacing to establish hierarchy.
- Keep body text comfortable for long desktop sessions.
- Avoid tiny labels that become tiring in tables and forms.
- Indonesian labels may be longer; layouts must allow wrapping or truncation with tooltips where appropriate.
- Do not rely on all-caps labels except for small section markers.

### 5.2 Spacing Scale

Use an 8px-based spacing rhythm adapted for desktop density.

Recommended behavior:

- Compact spacing inside tables, filters, and dense forms.
- More generous spacing between unrelated page sections.
- Consistent page padding so lists, forms, and details align across modules.
- Avoid large marketing-style whitespace that reduces management efficiency.
- Overall density is comfortable-compact: efficient enough for management work, but not cramped.

### 5.3 Border Radius

Use restrained rounded corners:

- Standard controls and cards: 8-12px radius.
- Dense table cells and chips: smaller radius.
- Modal/drawer panels: medium radius where appropriate.
- Avoid pill-shaped text containers except for chips, badges, and search/filter tokens.

### 5.4 Surface and Elevation

Use tonal surfaces, borders, and subtle elevation.

Rules:

- Base canvas should be neutral off-white.
- Primary surfaces should use subtle borders rather than heavy shadows.
- Shadows are reserved for modal, drawer, search overlay, and floating layers.
- Avoid nested cards. Sections should be full-width layouts or framed tools; cards should represent repeated items, stats, or contained controls.
- Pastel surface tints are allowed only as subtle section backgrounds or accents.

### 5.5 Icon Style

Icons should be simple, line-based, and consistent in stroke weight.

Rules:

- Use icons to improve scanning in sidebar, buttons, status, and utilities.
- Pair icons with labels in navigation.
- Icon-only buttons need accessible labels/tooltips.
- Avoid decorative icon clusters.

### 5.6 Divider Usage

Use dividers to clarify structure, not to decorate.

Recommended use:

- Sidebar groups.
- Header/content separation.
- Table row separation.
- Form sections.
- Drawer/modal sections.

Avoid excessive borders around every small element.

### 5.7 Form Density

Forms should be readable and efficient:

- Top-aligned labels.
- Clear required/optional behavior.
- Field-level validation near the field.
- Preserve input on recoverable errors.
- Use two-column desktop layouts only when fields remain easy to scan.
- Use single-column forms in modals/drawers unless the modal is intentionally wide.

### 5.8 Table/List Density

Management lists should be dense but readable:

- Tables for ledger, import preview, tasks, assets, and audit logs.
- Lists for notes, search results, and compact summaries.
- Support filters, sorting, pagination, row selection, and bulk-action toolbar where relevant.
- Maintain strong row hover/focus states.
- Use sticky table headers for long lists when useful.
- Finance ledger, forms, and tables must stay clean and professional; pastel should support hierarchy without reducing legibility.

### 5.9 Empty, Loading, and Error States

Empty states:

- Explain the real current state.
- Offer the next legitimate action.
- Do not fake data.
- Finance Dashboard before backend availability must show a legitimate empty/placeholder state.
- Use restrained pastel accents or simple icons, not decorative illustrations.

Loading states:

- Use skeletons matching final layout.
- Avoid spinners as the only feedback on large surfaces.

Error states:

- State what failed and what the Owner can do.
- Keep filters and form input intact.
- Use destructive color only for true errors/destructive states.

### 5.10 Light and Dark Mode Behavior

Light mode is the priority for M14 shell approval. Dark mode is deferred until the light shell is approved.

Light mode:

- Calm neutral canvas.
- Clear surface layering.
- Strong text contrast without harsh black-on-white glare.
- Pastel accents applied with safe contrast and restraint.

Dark mode:

- Deferred for now.
- Avoid pure black backgrounds.
- Preserve table readability, focus states, and form contrast.
- Keep semantic colors distinguishable but muted.

### 5.11 Semantic Color Roles

Use the final pastel direction for module accents while preserving semantic roles:

| Role | Purpose |
|---|---|
| Canvas | App background |
| Surface | Main panels, cards, tables |
| Surface muted | Sidebar, filter bars, secondary panels |
| Border | Dividers and control outlines |
| Text primary | Main readable text |
| Text secondary | Metadata and helper text |
| Primary action | Main positive action |
| Secondary action | Lower-priority action |
| Accent Work | Workspace module identity, based on pastel blue |
| Accent Personal | Ardspace module identity, based on soft lilac |
| Accent Finance | Finance module identity, based on muted sage or blue-lavender |
| Accent Notes | Ardnotes module identity, based on blush pink or lilac |
| Success | Completed/successful state |
| Warning | Review needed, pending, import warning |
| Danger | Error, destructive action |
| Info | System status and neutral guidance |

---

## 6. App Shell Specification

### 6.1 Desktop Shell

Required regions:

- Persistent desktop sidebar.
- Sticky header.
- Global Search in header.
- Quick Capture entry in header.
- Breadcrumb for nested pages.
- System status area.
- Profile/settings access.
- Main content area.
- Optional contextual right panel.
- Modal/drawer layer.
- Toast/system banner layer.

### 6.2 Sidebar

The sidebar is persistent on desktop. Expanded width should be around 240px. Collapsed width should be around 72px.

It contains:

Primary modules:

1. Dashboard
2. Workspace
3. Ardspace
4. Finance
5. Ardnotes
6. Areas & Routines
7. Worknowledge

Secondary utilities:

- Tools
- Settings

Rules:

- Primary modules must be visually grouped above secondary utilities.
- Tools is a secondary sidebar utility, not a primary module and not hidden only inside Settings.
- Active state must be clear through background, left marker, icon/text color, or a combination.
- Hover state must be subtle and predictable.
- Collapsed state must preserve recognizable icons and tooltips.
- Badges may show meaningful counts/status only; avoid fake badges.
- Section groups should reduce scanning cost without over-labeling.

### 6.3 Header

Header contains:

- Page title or compact current context.
- Breadcrumb on nested pages.
- Global Search input or button.
- Quick Capture button.
- System status.
- Profile/settings menu.

Rules:

- Header is sticky.
- Header should not duplicate sidebar navigation.
- Header should support fast context switching without crowding.

### 6.4 Global Search

Design as a global overlay/panel for the first version.

Behavior:

- Triggered from header search.
- Shows grouped results across modules.
- Results deep-link to canonical routes.
- Dedicated advanced results page is deferred.

### 6.5 Quick Capture

Design as a global panel or modal.

Behavior:

- Accessible from every authenticated page.
- Supports destination selection.
- Keeps capture lightweight; Android remains daily execution/capture primary.

### 6.6 Content Width and Page Padding

Desktop pages should use the available width intentionally:

- Tables and ledgers can use wide layouts.
- Editors and forms should use comfortable readable widths.
- Detail pages can use main + right panel layouts.
- Page padding should be consistent across modules.

### 6.7 Optional Contextual Right Panel

Use for:

- Row detail preview.
- Filter details.
- Related module links.
- Quick Capture if implemented as side panel.

Avoid using it as a mandatory navigation destination.

### 6.8 Responsive Collapse Behavior

Responsive behavior is secondary but required:

- Sidebar collapses into drawer on narrow screens.
- Header search becomes icon-triggered overlay.
- Tables may become stacked rows or horizontal-scroll tables.
- Modals/drawers can become full-screen panels.
- Bulk actions can move to a bottom action bar after row selection.

---

## 7. Navigation Visual Hierarchy

### 7.1 Primary Modules

Primary modules are visually dominant in the sidebar:

- Dashboard
- Workspace
- Ardspace
- Finance
- Ardnotes
- Areas & Routines
- Worknowledge

Expected behavior:

- Active module has the strongest nav treatment.
- Hover uses subtle surface shift.
- Collapsed state uses icon plus tooltip.
- Badges only show real counts/status.
- Module accents may appear as a small marker, icon accent, selected tab, badge, or subtle section background, not as full-page color flooding.

### 7.2 Secondary Utilities

Secondary utilities:

- Tools
- Settings

Expected behavior:

- Visually separated from primary modules.
- Lower visual weight than primary modules.
- Still immediately accessible from desktop sidebar.

### 7.3 Section Group Behavior

Recommended grouping:

- Main: Dashboard, Workspace, Ardspace, Finance, Ardnotes, Areas & Routines, Worknowledge.
- Utilities: Tools, Settings.

Avoid grouping by Android concepts such as Today/Focus/Capture because Web IA is management-first.

---

## 8. Shared Component Inventory

Minimum reusable components:

| Component | Design notes |
|---|---|
| Page header | Title, subtitle, main action, optional secondary actions |
| Breadcrumb | Compact, clickable hierarchy, visible on nested pages |
| Sidebar item | Icon, label, active/hover/collapsed/badge states |
| Module tabs | Horizontal tabs for module sub-navigation |
| Summary/stat card | Small set of meaningful metrics or empty placeholder |
| Data table | Sort, row hover, selection, sticky header option |
| Filter bar | Search, dropdown filters, date range, clear filters |
| Search input | Header and in-page variants |
| Empty state | Real state, short copy, legitimate next action |
| Error state | Clear failure, retry/action, preserves context |
| Skeleton | Layout-matched loading placeholder |
| Modal | Short forms and confirmations |
| Drawer | Contextual create/edit or row preview |
| Confirmation dialog | Destructive or externally visible actions |
| Form fields | Text, textarea, select, checkbox, segmented choice |
| Status badge | Settled, pending, reimbursed, cancelled, draft, active |
| Category chip | Module and Finance category labels |
| Date picker | Date and date range selection |
| Currency input | Integer IDR entry, clear formatting, validation |
| Toast/system banner | Save, import, backup, auth/session, API status |
| Pagination | Page, page size, total count |
| Bulk-action toolbar | Appears after selection, clear selected count |

---

## 9. Screen Families

Stitch should design screen families so pages share one system instead of becoming separate products.

| Family | Screens included | Shared pattern |
|---|---|---|
| Dashboard | App overview, Command Day summary, Finance placeholder | Summary cards, recent items, empty module blocks |
| Management list | Workspace tasks, Finance transactions, assets, tools, import history | Page header, filter bar, table/list, pagination, bulk actions |
| Detail page | Project detail, account detail, transaction detail, asset detail | Breadcrumb, header actions, tabs, main detail, related right panel |
| Editor | Ardnotes note/blog editor, long forms | Navigation context, editor canvas, metadata panel, save states |
| Finance overview | Finance summary and accounts snapshot | Account cards/list, legitimate empty state, period controls |
| Finance ledger | Transactions and reimbursements | Dense table, filters, status badges, currency columns, row actions |
| Finance import workflow | Import upload, preview, commit result | Stepper/progress, warnings, editable preview table, commit confirmation |
| Settings | Profile, AI, Integrations, Appearance, Data Admin | Settings side nav, form sections, explicit save actions |
| Global overlay/modal | Search, Quick Capture, account modal, confirmation | Overlay shell, keyboard-friendly layout, focused task flow |

---

## 10. First Stitch Batch

Create the first Stitch work in a small batch. The goal is to validate the shell, density, Finance treatment, and global overlays before expanding the rest of the application.

Desktop viewport target for all first-batch screens:

- Primary: 1440 x 900.
- Secondary check: 1280 x 800.
- Responsive expectation: define collapse behavior, but do not optimize for mobile-first layouts.

### 10.1 Global App Shell + Dashboard

Purpose:

- Establish the Web shell, navigation, header utilities, and Dashboard summary model.

Main regions:

- Sidebar, sticky header, content area, optional right/status region.
- Dashboard content with Command Day read-only summary, workload snapshot, recent items, and Finance placeholder.

Key components:

- Sidebar item, page header, summary/stat card, empty state, system banner, breadcrumb behavior sample.

Important states:

- Finance unavailable empty/placeholder state.
- Loading skeleton for dashboard cards.
- Partial error state for a module block.

Navigation relationship:

- Root authenticated route `/`.
- Links into primary modules.

Responsive expectation:

- Sidebar collapses to drawer; summary cards reflow.

### 10.2 Finance Overview

Purpose:

- Establish Finance as a native primary module with account and monthly summary structure.

Main regions:

- Finance page header, module tabs, period selector, account area, summary area, empty state area.

Key components:

- Module tabs, summary/stat cards, account list/card, empty state, primary action button.

Important states:

- No accounts yet.
- Backend/data not available placeholder.
- Loading summary.
- API error.

Navigation relationship:

- `/finance`
- Links to Accounts, Transactions, Reimbursements, Import.

Responsive expectation:

- Account and summary regions stack on narrow screens.

### 10.3 Finance Transactions

Purpose:

- Define the primary ledger management surface.

Main regions:

- Page header, finance tabs, filter bar, ledger table, pagination, bulk-action toolbar.

Key components:

- Data table, filter bar, date picker, currency formatting, status badge, category chip, pagination, bulk-action toolbar.

Important states:

- Empty ledger.
- Filtered no-results.
- Selected rows with bulk actions.
- Validation/API error banner.

Navigation relationship:

- `/finance/transactions`
- Row links to transaction detail; create transaction opens modal/drawer.

Responsive expectation:

- Table can horizontally scroll or transform into stacked rows.

### 10.4 Finance Reimbursements

Purpose:

- Focus on pending and reimbursed money tracking without mixing it into generic ledger summary.

Main regions:

- Reimbursements header, filters, pending list, reimbursed/history list.

Key components:

- Status badge, currency amount, filter bar, data table/list, empty state.

Important states:

- No pending reimbursements.
- Pending item selected.
- Reimbursement completed.
- Error for invalid status transition.

Navigation relationship:

- `/finance/reimbursements`
- Links to related transaction detail.

Responsive expectation:

- Pending and history sections stack.

### 10.5 Finance Import Preview

Purpose:

- Design the review-before-commit workflow for imported finance data.

Main regions:

- Step header, account context, summary strip, warning area, editable preview table, commit/cancel actions.

Key components:

- Stepper, warning banner, data table, inline status/category controls, category chip, bulk selection, confirmation dialog.

Important states:

- CASHFLOW rows requiring Owner review.
- Duplicate rows marked as skipped.
- New categories highlighted.
- Rows without external ID warning.
- Commit disabled until required review is complete.

Navigation relationship:

- `/finance/import/preview`
- Follows `/finance/import`; commit result links to Import History.

Responsive expectation:

- Wide desktop table preferred; narrow screens use horizontal scroll.

### 10.6 Account Detail

Purpose:

- Define dedicated detail layout for a Finance account.

Main regions:

- Breadcrumb, account header, balance summary, tabs, transaction list, related actions.

Key components:

- Page header, breadcrumb, module tabs/detail tabs, summary cards, data table, status badge, modal trigger for account edit.

Important states:

- Account with no transactions.
- Account archived/not found error.
- Loading account and transactions.

Navigation relationship:

- `/finance/accounts/:accountId`
- Account create/edit remains modal for MVP.

Responsive expectation:

- Detail tabs and transaction list stack cleanly.

### 10.7 Global Search Overlay

Purpose:

- Establish app-wide command-search behavior.

Main regions:

- Overlay container, search input, grouped results, keyboard hints, empty/error states.

Key components:

- Search input, result row, category chip, status badge, empty state, skeleton.

Important states:

- Initial prompt state.
- Results grouped by module.
- No results.
- Search error.

Navigation relationship:

- Opens from header on any authenticated page.
- Result selection routes to canonical detail/list pages.

Responsive expectation:

- Desktop overlay centered or panel-like; narrow screens full-screen.

### 10.8 Quick Capture Panel

Purpose:

- Establish global capture as a focused utility, not a full primary section.

Main regions:

- Panel header, capture input, destination selector, optional AI/capture result area, actions.

Key components:

- Drawer/modal, textarea, segmented destination control, form fields, status banner, toast.

Important states:

- Empty input.
- Draft text entered.
- Processing/loading.
- Capture result ready.
- Recoverable error with text preserved.

Navigation relationship:

- Opens from header on any authenticated page.
- Captured item routes to destination module after save/apply.

Responsive expectation:

- Desktop side panel or modal; narrow screens full-screen.

---

## 11. Content Rules

Language:

- Primary UI language is Indonesian.
- Technical terms may remain English when more natural: Import, Export, Filter, Status, Dashboard, Quick Capture.
- Copy should be short, natural, and actionable.

Sample content:

- Use realistic sample content only to show hierarchy and layout.
- Do not present sample content as product requirements.
- Do not invent fake metrics as real states.
- Finance Dashboard before backend availability must show a legitimate empty/placeholder state.

Finance content constraints:

- Amounts are integer IDR.
- Pending reimbursables are separate from actual balance.
- Transfers are movement between accounts, not income/expense.
- Import preview must clearly mark duplicates, CASHFLOW review rows, rows without external ID, and new categories.

Tone:

- Direct and calm.
- Avoid cute microcopy.
- Prefer clear next actions: "Tambah akun", "Tinjau baris", "Coba lagi", "Buka transaksi".

---

## 12. Stitch Execution Strategy

Execution rules:

1. Create screens in small batches.
2. Approve the shell and design language first.
3. Reuse the approved shell, navigation, component language, and density in later screens.
4. Do not ask Stitch to design the entire application in one pass.
5. Do not request implementation code from Stitch.
6. Do not let each module invent its own app shell.
7. Start with the first batch listed in this brief.
8. Use Finance screens to validate data density, table behavior, empty states, and native module treatment.

The first Stitch output should prove:

- The desktop shell works.
- Finance feels native to Paralife.
- Global utilities are clear but secondary.
- Empty/loading/error states are part of the design language.
- The system can scale from dashboard to dense ledger and import review workflows.

---

## 13. Final Visual Decisions

These Owner visual decisions are final for M14 Step 3A:

| Decision | Final direction |
|---|---|
| Visual identity | Soft pastel productivity workspace |
| Font | Inter |
| Mode priority | Light mode first |
| Dark mode | Deferred until light shell is approved |
| Sidebar expanded width | Around 240px |
| Sidebar collapsed width | Around 72px |
| Density | Comfortable-compact |
| Radius | 8-12px for standard controls and cards |
| Main surfaces | Subtle borders |
| Shadows | Modal, drawer, search overlay, and floating layer only |
| Charts | Deferred |
| Decorative illustration | Not used |

---

## 14. Remaining Owner Visual Decisions

These are visual decisions only. They do not reopen IA or override the final pastel direction.

| Decision | Recommended direction |
|---|---|
| Pastel tuning | Validate exact balance of periwinkle, lilac, lavender, and blush in the first shell batch |
| Finance accent | Choose muted sage or blue-lavender after seeing it beside Workspace, Ardspace, and Ardnotes |
| Module accent intensity | Use subtle accents; Owner should approve how visible active nav, tabs, and summary cards feel |

---

## 15. Brief Status

This brief is ready for M14 Step 3A. After approval, the next step is to write a small Stitch shell prompt using this document as source of truth.
