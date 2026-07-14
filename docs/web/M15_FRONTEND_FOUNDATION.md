# M15 — React Frontend Foundation (Historical)

Created: 2026-06-29

Original branch: `feature/web-redesign-prep`

Milestone status at completion: BUILD VERIFIED · AUTOMATED TESTED

M15 introduced the React, Vite, and TypeScript application under `/app`. At that
time it intentionally coexisted with a Jinja/vanilla-JavaScript interface and
used temporary placeholder screens and fixture-backed Finance UI.

Those transitional files and routes are no longer part of the repository. The
current application is React-only, Finance uses the backend API, and public
Notes delivery is disabled in favor of n8n publishing.

This file is retained only as a milestone index. It is not an operating guide
and its original commands, temporary file layout, and limitations have been
retired. Use the maintained documents instead:

- [Current web state](CURRENT_STATE.md)
- [Web architecture](WEB_ARCHITECTURE.md)
- [Repository structure](../repository/REPOSITORY_STRUCTURE.md)
- [Backend operating guide](../../backend/README.md)
- [Security audit](../security/WEB_SECURITY_AUDIT.md)

Historical outcomes preserved from M15:

- React Router and the authenticated `/app` shell were established.
- The typed API client adopted cookie credentials, CSRF headers, and explicit
  unauthorized handling.
- Shared components and design tokens created the frontend foundation.
- Vite output was integrated with FastAPI static delivery.
- Temporary fixture and placeholder code was explicitly designed to be removed
  after real modules and API adapters became available; that cleanup is now
  complete.
