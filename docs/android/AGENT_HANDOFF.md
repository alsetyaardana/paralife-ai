# Android Agent Handoff

- `CLAUDE.md` is authoritative.
- Android is daily execution; Web is full management; both share backend rules and entities.
- Inspect current source and [CURRENT_STATE.md](CURRENT_STATE.md). Historical branch/worktree instructions are obsolete.
- Follow DTO -> Repository -> ViewModel -> Compose UI and preserve lifecycle, navigation, insets, accessibility, gestures, cookie session, and CSRF behavior.
- Use isolated local/test backend data. Never point automated tests at production or a valued local database.
- Label JVM tests, builds, device checks, and physical validation accurately.
- Review backend contract changes for compatibility across both clients.

Historical milestone details remain in Git history and [PATCH_NOTES.md](../repository/PATCH_NOTES.md).
