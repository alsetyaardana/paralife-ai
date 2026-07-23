# Android Client - Current State

Last repository verification: 2026-07-14 final inspection by source review.

Android is the daily-execution client and shares the FastAPI domain model with Web. Current source includes authentication/session expiry, Today, tasks/activities, planner, routines, focus, capture/AI review, search, Finance summary/today transactions/quick expense, More, network status, and the shared design system.

Architecture follows DTO -> Retrofit API -> Repository -> ViewModel -> Compose UI. Session cookies persist through the configured cookie jar; CSRF is returned by login/bootstrap, attached to mutations, and cleared on logout/unauthorized handling.

This final repository audit did not run Gradle, an emulator, ADB, or a physical device, so no new BUILD/DEVICE/PHYSICALLY VERIFIED claim is made here. Dated evidence remains in [PATCH_NOTES.md](../repository/PATCH_NOTES.md) and historical milestone docs.

Known limitations:

- Production release signing is external to the repository.
- Instrumented Compose tests require a device/emulator and are not equivalent to JVM tests.
- Some flows intentionally expose a smaller daily-execution subset than Web; full Finance administration/import remains Web-focused.

## Working rules for agents

- `CLAUDE.md` is authoritative; inspect current source rather than relying on historical branch/worktree instructions, which are obsolete.
- Follow DTO -> Repository -> ViewModel -> Compose UI and preserve lifecycle, navigation, insets, accessibility, gestures, cookie session, and CSRF behavior.
- Use isolated local/test backend data. Never point automated tests at production or a valued local database.
- Label JVM tests, builds, device checks, and physical validation accurately.
- Review backend contract changes for compatibility across both clients.

Historical milestone details remain in Git history and [PATCH_NOTES.md](../repository/PATCH_NOTES.md).
