# M21 Production Data Migration - Historical Record

Date: 2026-06-30. Status: completed and superseded by current production operations documentation.

This milestone migrated a read-only legacy production export into the then-primary local database while preserving Finance data. Categories, areas, projects, tasks, activities, routines/logs, playbooks, notes/categories, work assets, tools, attachments, and safe AI-setting fields were reconciled. Sessions, encrypted provider keys, and absent focus-session data were intentionally excluded. Attachment UUIDs were preserved after collision checks; a note slug conflict was renamed deterministically.

Finance invariants were checked before and after the migration and remained unchanged. Pre-migration database copies and a manifest were created under the milestone's ignored scratch directory. The historical machine-specific paths are intentionally omitted; they are not valid current restore or deployment instructions.

Current production source, backup, restore, and rollback facts are maintained in:

- [Docker Production Guide](../deployment/DOCKER_PRODUCTION_GUIDE.md)
- [Backup and Restore](../deployment/BACKUP_RESTORE.md)
- [Rollback](../deployment/ROLLBACK.md)

Detailed original evidence remains available in Git history.
