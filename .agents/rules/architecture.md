# Architecture Rules

Paralife uses a shared FastAPI backend, a React management client, and a native
Android execution client. Shared business meaning and validation belong in the
backend/domain layer.

## Backend

- `backend/app/main.py` owns application assembly, middleware, lifecycle, health,
  authentication shell routes, and router registration.
- `backend/app/models.py` is the SQLAlchemy schema source of truth.
- `backend/app/core/` owns cross-cutting API, auth, configuration, crypto,
  database, date, attachment, migration, schema, helper, and serializer code.
- `backend/app/features/` owns domain behavior: `ai`, `ardfinance`, `ardspace`,
  `backup`, `command_day`, `files`, `focus`, `notes`, `search`, `tools`, and
  `workspace`.
- Put reusable domain logic in a feature service; routers validate transport
  input and translate errors to HTTP responses.
- Keep migrations backward-compatible and idempotent where practical. Do not
  change database constraints without reading the database-schema skill.

## Web

- `web/src/api/` owns typed HTTP contracts.
- Pages and components own presentation state, not duplicated backend rules.
- React Router routes live under `/app`; FastAPI serves the built SPA and API.
- Public Notes pages and Jinja templates are not part of the current runtime.

## Android

- Follow DTO → Repository → ViewModel → Jetpack Compose UI.
- Android and Web consume the same backend entity meaning and authorization.
- Keep environment-specific base URLs in product flavors, not feature code.

## Boundaries

- Preserve authentication, CSRF, user isolation, and module separation.
- Workspace and Ardspace share entity types but remain distinguishable by their
  module/category relationships.
- Avoid new root-level application modules or broad cross-domain refactors
  without a concrete architectural need and owner approval.
