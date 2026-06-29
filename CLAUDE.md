# CLAUDE.md

## Project

Paralife is a unified personal operating system for Work and Life.

Core philosophy:

* Rigid Structure. Fluid Execution.
* Structured data is the foundation.
* Daily execution should remain fast, clear, and adaptive.
* Work and Personal stay connected but distinguishable.
* AI assists users without replacing control.

## Client Roles

### Android

Android is the daily execution client.

Focus:

* Today
* Tasks and activities
* Planning and timeboxing
* Routines
* Focus
* Quick Capture
* Lightweight search

Prioritize speed, simplicity, native Android behavior, and low interaction cost.

### Web

Web is the full-management client.

Focus:

* Deep project and task management
* Workspace structure
* Reporting and history
* Configuration
* Bulk operations
* Finance
* Data administration

Web should complement Android, not copy it.

### Shared Backend

Android and Web use the same backend and domain model.

Therefore:

* Shared business rules belong in the backend/domain layer.
* Shared entities must keep the same meaning across clients.
* APIs must not be coupled to temporary UI layouts.
* Avoid duplicated business logic.
* Preserve compatibility unless a breaking change is approved.

## Source of Truth

Current source code and repository documentation are authoritative.

Do not rely only on chat history.

When something is unclear:

* Inspect the relevant code.
* Check the relevant docs.
* Report conflicts instead of guessing.

## Documentation

Keep `CLAUDE.md` stable and general.

Record changing information in the appropriate docs, including:

* Current state
* Architecture
* API contracts
* Domain models
* Decisions
* Known limitations
* Verification status
* Next actions

Update docs whenever implementation changes the project state.

Documentation must match what is actually implemented and verified.

## Working Rules

* Follow the active task and non-goals.
* Do not add unrelated features.
* Avoid broad refactors without a concrete need.
* Do not auto-proceed to the next milestone.
* Stop when acceptance criteria are met.
* Escalate unresolved product, architecture, security, or data decisions.

Default reasoning: Low.

Use higher reasoning only for ambiguity, cross-system issues, migrations, security, or serious blockers.

## Git Safety

* Never work directly on `main`.
* Use the assigned branch/worktree.
* Do not modify unrelated files.
* Do not commit secrets, runtime databases, WAL files, local env files, or generated artifacts.
* Do not merge, force-push, rewrite history, or delete branches without approval.

## Backend and Data Safety

* Preserve auth, authorization, CSRF, and user isolation.
* Keep migrations controlled and backward-compatible.
* Validate input at the backend boundary.
* Never expose secrets to clients.
* Avoid destructive data changes without approval.
* Keep imports and migrations idempotent where practical.

## Client Development

### Android

* Use Kotlin and Jetpack Compose.
* Follow the established DTO → Repository → ViewModel → UI pattern.
* Respect lifecycle, navigation, insets, accessibility, and system gestures.
* Verify important workflows on a physical device when required.

### Web

* Follow the established framework and architecture.
* Design for desktop management and information density.
* Preserve existing workflows during staged redesign.
* Keep business logic out of presentation components.

## UX Principles

* Prefer clarity over decoration.
* Use explicit labels and nearby validation.
* Keep forms readable and scrollable.
* Prevent duplicate submissions.
* Confirm destructive actions.
* Preserve user input during recoverable errors.
* Do not add content only to fill empty space.

## Verification

Use labels accurately:

* CODE VERIFIED
* BUILD VERIFIED
* AUTOMATED TESTED
* BROWSER VERIFIED
* DEVICE VERIFIED
* PHYSICALLY VERIFIED
* DEPLOYMENT VERIFIED

Do not treat build success, API calls, ADB commands, simulations, or automated tests as higher verification than they actually are.

## Reporting

Use concise reports:

Implemented:

* ...

Verified:

* ...

Not verified:

* ...

Known limitations:

* ...

Docs updated:

* ...

Branch / commit / push:

* ...

Status:

* Complete / Ready for Owner Validation / Partial / Blocked

## Stop Conditions

Stop and report when:

* Scope is ambiguous
* Docs conflict with source
* Data loss risk exists
* Auth or compatibility is unclear
* Required verification is unavailable
* Work expands beyond scope
* Owner approval is required
