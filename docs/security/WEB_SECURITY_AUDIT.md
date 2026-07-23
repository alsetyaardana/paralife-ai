# Web Security Audit

Last verified: 2026-07-14 final repository inspection.

## Result

- Critical unresolved: 0.
- High unresolved: 0.
- Runtime Python and npm dependency audits: clean at the final gate.
- Production deployment performed by this audit: no.

## Boundaries verified

- Authentication uses Argon2 password hashes, opaque server-side sessions, hashed session tokens, HttpOnly cookies, expiry, active-user checks, and per-address login throttling.
- Login throttling uses Uvicorn's trusted `request.client`; raw forwarding headers are not trusted directly.
- Mutations use constant-time CSRF-token comparison. GET APIs use session authentication.
- Trusted hosts, CSP, MIME sniffing protection, frame protection, same-origin referrer policy, permissions policy, and production-only HSTS are applied globally.
- `safeNextPath()` restricts login redirects to internal `/app` paths.
- OpenAPI/ReDoc are disabled in the deployed app.

## Data and authorization model

Paralife is a single-owner/shared-data vault. Domain entities do not carry `user_id`/`owner_id`; multiple login records see the same domain data. Authentication protects the vault, but accounts are not tenant-isolation boundaries. Do not give accounts to mutually untrusted users. A future multi-tenant product would require an approved schema migration and ownership checks across every query and attachment relation.

## Notes, webhooks, and attachments

- Public Notes are disabled: `/notes` and `/notes/{slug}` return 410.
- The former public `/media/*` surface is absent.
- Attachment list/upload/preview/download/delete routes require authentication; mutations require CSRF.
- Stored filenames are UUID-derived, extensions/MIME/signatures and size are checked, and resolved paths must remain under the upload root.
- Publish/unpublish/image/content endpoints require session + CSRF and update local publish state only after upstream success.
- Raw upstream response/error bodies, cookies, CSRF tokens, and webhook URLs are not forwarded to clients or logged.
- Webhook targets are owner-configured HTTP(S) URLs. Because the owner account can configure arbitrary URLs, this is an administrative trust boundary rather than a tenant-safe outbound allowlist.

## Dependency findings

The audit found Vite 5 development-server advisories (one high, one moderate). Vite and the React plugin were upgraded to patched compatible versions and the full frontend gate passed. The unused coverage plugin was removed. `npm audit` and `npm audit --omit=dev` then reported zero vulnerabilities.

Python runtime pins are direct and used. Pydantic remains explicit. `pip-audit`, `pip check`, tests, and container build are final merge gates; dated results are recorded in [PATCH_NOTES.md](../repository/PATCH_NOTES.md).

## Functional security/reliability fixes in this audit

- Ignored caller-supplied forwarding headers for login rate limiting.
- Removed the hidden 50-result-per-entity search truncation.
- Validated Finance category references and allowed an explicit category clear.
- Rejected same-account transfers and synchronized both linked transfer legs on edit.
- Removed obsolete source archives/scripts/fixture UI that could mislead operators or leak stale behavior.
- Removed environment variables that were documented but unused; webhook/provider configuration remains in authenticated Settings.

## Accepted limitations

- Single-owner, not multi-tenant.
- CSP `style-src` retains `'unsafe-inline'` because React components still use inline style properties; removing it requires a broader UI refactor.
- Search collects matching rows before global cross-entity sorting; acceptable for the current personal dataset but not large-scale service use.
- Production HSTS is effective only when requests arrive over HTTPS through the real proxy.

Historical findings are available in Git history and dated patch notes; this document represents the current security state.
