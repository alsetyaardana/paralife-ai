# Repository Structure

Last verified: 2026-07-17 emergency regression hotfix.

```text
.
|-- android/        Native Kotlin/Compose daily-execution client
|-- backend/        FastAPI application, SQLAlchemy models, tests, Docker assets
|   |-- app/core/   auth, configuration, database, migrations, shared helpers
|   |-- app/features/ feature routers and services
|   |-- app/static/ tracked brand/favicon assets; generated SPA is ignored
|   |-- tests/      pytest suite
|   `-- docs/archive_v1/ explicitly historical v1 documentation
|-- web/            React/TypeScript/Vite SPA and Vitest tests
|-- docs/           current docs plus dated milestone/discovery records
|-- design/         approved design references
`-- .agents/        project rules, skills, and historical patch notes
```

## Generated and local-only paths

- `backend/app/static/web-app/`: output of `npm run build`.
- `web/node_modules/`, `web/*.tsbuildinfo`: npm/TypeScript artifacts.
- `backend/data/*.db`, WAL/SHM files, and `backend/data/uploads/*`: runtime data.
- `.env`, `.env.production`, `.venv/`, caches, logs, `scratch/`, and `outputs/`: local-only.

No runtime database, build output, cache, log, or credential is intentionally tracked. `backend/data/uploads/.gitkeep` is the only tracked upload-directory placeholder.

## Active entry points

- Backend: `backend/app/main.py`.
- ORM schema: `backend/app/models.py`; backward-compatible SQLite changes: `backend/app/core/migrations.py`.
- Web: `web/src/main.tsx` -> `web/src/App.tsx`.
- Workspace/Ardspace shared routing shell: `web/src/pages/workspace/WorkspaceModuleLayout.tsx`; module context and base-path helpers: `web/src/pages/workspace/ModuleContext.tsx`.
- Unified Task/Activity list and URL query contract: `web/src/pages/workspace/items/`.
- Shared viewport editor and authenticated attachment manager: `web/src/components/EditModal/` and `web/src/components/AttachmentPanel/`.
- Android: `android/app/src/main/java/com/paralife/ai/MainActivity.kt`.
- Container build: `backend/Dockerfile`; generic runtime definition: `backend/compose.yaml`.

`backend/docs/archive_v1/`, milestone documents, migration reports, and dated discovery reports are retained as historical evidence. They are not current setup or operations instructions.
