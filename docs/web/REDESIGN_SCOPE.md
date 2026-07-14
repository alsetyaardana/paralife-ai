# Web Redesign Scope (Historical Design Record)

This record preserves the approved direction of the staged Web redesign. The
original Jinja coexistence plan, temporary screens, and file-level migration
checklist are complete and have been removed to avoid presenting retired paths
as current instructions.

The enduring scope decisions are:

- Web is the full-management client; Android is the daily execution client.
- Shared business rules and entity meaning live in the backend.
- Workspace and Ardspace are connected but explicitly distinguishable.
- Management screens prioritize clarity, density, nearby validation, and safe
  bulk operations over decoration.
- Authentication, CSRF, deep links, recoverable form input, and destructive
  confirmations must remain intact throughout UI changes.
- Public Notes rendering is outside Paralife; authenticated publishing delegates
  to configured n8n webhooks.

The redesign is implemented as a React/Vite application. Current routes,
components, verification state, and known limits are documented in:

- [Current web state](CURRENT_STATE.md)
- [Web architecture](WEB_ARCHITECTURE.md)
- [Security audit](../security/WEB_SECURITY_AUDIT.md)
- [Repository structure](../repository/REPOSITORY_STRUCTURE.md)

Future redesign work must start from current source and those maintained docs,
not from this historical scope record.
