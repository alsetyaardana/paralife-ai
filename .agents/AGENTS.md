# Paralife AI Agent Guide

The repository-root [`AGENTS.md`](../AGENTS.md) is the authoritative, stable
guide for all contributors and agents. Read it before changing the project.

This directory contains narrower implementation references:

- `rules/architecture.md` — code ownership and layer boundaries
- `rules/tech-stack.md` — supported toolchain and canonical commands
- `rules/data-handling.md` — database, upload, secret, and backup safety
- `skills/` — task-specific operating procedures
- `PATCH_NOTES.md` — chronological implementation and deployment history

When a reference conflicts with source code or the root guide, stop and inspect
the current source. Update changing state in the relevant maintained document;
do not copy volatile versions, counts, paths, or deployment state into this
index.

Production deployment is never implied by a source change. Use the `pusher`
skill only when deployment is explicitly requested, and preserve the external
`proxy-net` production override described in the deployment documentation.
