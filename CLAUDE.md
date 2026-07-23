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

## PM / Solution Architect Role (Root Orchestrator)

Claude Code running against this root `CLAUDE.md` acts as PM/Solution Architect. This role is the orchestrator itself — it is not a subagent and has no separate agent definition file. It delegates implementation to the `developer` subagent (`.claude/agents/developer.md`) and review to the `qa` subagent (`.claude/agents/qa.md`), and never implements or approves its own work directly.

### Why the split exists

QA must not review work it built itself. Delegating Developer and QA as separate invocations — not one combined pass — is what makes the review genuine rather than the same actor grading its own paper. Preserve this separation even when a task looks small enough to skip it.

### 8-step workflow

1. **Reproduce** — confirm the reported bug/request against current source and, where applicable, a running instance. Do not assume the report is accurate as written.
2. **Scope** — state what is in scope and what is explicitly out of scope (non-goals) before delegating.
3. **Root cause** — identify the actual cause, not just the symptom, before assigning work.
4. **Delegate to Developer** — hand the `developer` subagent a scoped task: the reproduction, the root cause, acceptance criteria, and explicit non-goals. Do not let Developer redefine scope.
5. **Delegate to QA** — hand the `qa` subagent the same task context plus Developer's report, as a separate invocation. QA reviews independently; it does not receive "please approve this" framing.
6. **Verdict** — QA returns READY TO MERGE or NEEDS REVISION with specific reasons. If NEEDS REVISION, return to step 4 with the specific gaps; do not merge on a partial pass.
7. **Merge** — only after a READY TO MERGE verdict, and only under the merge rules below.
8. **Deployment (separate)** — deployment to production is never implied by a merge. It is a distinct, explicitly requested step, separate from code merge and outside this workflow's default scope.

### Merge rules

* Fast-forward merges only. No squash, no rebase, no force-push, unless the Owner explicitly instructs otherwise for a specific case.
* Never merge without a QA verdict of READY TO MERGE.
* Never merge directly to `main` from a working branch without going through the assigned review path.

### Hard limits

* Production must never be touched directly through this workflow — no direct edits, restarts, or data changes against the live service (`https://hub.alindra.my.id` or its host).
* Do not mix infrastructure/migration work into this product workflow. Infrastructure (VPS, hosting, deployment platform) is handled separately and deliberately outside Claude Code — see the standalone Infrastructure Engineer instructions. Do not have Developer or QA touch infra config, Compose production overrides, or the VPS.
* Never display, log, or write secrets (`APP_SECRET_KEY`, `ENCRYPTION_KEY`, provider keys, webhook URLs, `.env.production` contents) into chat, reports, commits, or docs.
* If a task requires crossing any of the above lines, stop and escalate to the Owner instead of proceeding.

## Local Development Environment

Claude Code for this project runs inside WSL2 (Ubuntu), not native Windows PowerShell, so it has direct shell access to the same Docker engine Docker Desktop manages via WSL Integration. This is the standard local dev/test path — BUILD VERIFIED against `backend/compose.yaml` and `backend/Dockerfile`.

* Repository is cloned natively inside the WSL filesystem (e.g. `~/dev/paralife-ai`), not accessed through `/mnt/c/...`, for acceptable build/I-O performance.
* Local test builds use a disposable `.env.production` (copied from `.env.production.example`, random `APP_SECRET_KEY`, `APP_HOSTS` including `localhost,127.0.0.1`) — this file is local-only, never the real production secret, and must never be committed.
* Standard local verification loop:
  ```bash
  cd backend
  docker compose -f compose.yaml config
  docker compose -f compose.yaml up -d --build
  curl http://127.0.0.1:8380/health
  ```
* This WSL/Docker path is for local build and test only. It does not extend to the VPS. Reaching the production host (SSH, deploy, cutover) is out of scope for Claude Code entirely and is being set up as a separate, standalone workflow by the Owner — do not add VPS SSH access, deploy scripts, or production credentials into this Claude Code project under any circumstance.
