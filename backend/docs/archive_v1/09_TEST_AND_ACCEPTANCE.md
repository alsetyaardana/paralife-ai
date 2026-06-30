# 09 — Test and Acceptance

## Pre-change

- backup SQLite
- backup uploads
- copy source
- record active asset names
- run health check
- capture current UI screenshot

## Automated minimum

### Python

- syntax compile
- auth tests
- category/project/task/activity CRUD
- note publish permission
- attachment private/public access
- AI apply validation
- backup endpoint

### JavaScript

- syntax check
- Matrix excludes done
- Timebox excludes done
- List retains done
- module isolation
- forms submit correct payload

## Manual critical path

### Workspace

1. Create Category.
2. Create Project.
3. Create Task.
4. Create Activity.
5. Assign Q1–Q4.
6. Add timebox.
7. Mark item done.
8. Verify it disappears from Matrix and Timebox.
9. Verify it remains in List.
10. Restore status and verify quadrant returns.

### Ardspace

Repeat basic Project, Task, Activity, Matrix, and Timebox flow.

### Ardnotes

1. Create internal note.
2. Upload image.
3. Insert image into Markdown.
4. Publish public note.
5. Test anonymous access.
6. Confirm internal note and attachment remain private.

### AI

1. Empty webhook does not crash UI.
2. Invalid webhook returns user-readable error.
3. Draft result is previewed, not auto-committed.
4. Done item cannot receive AI timebox.
5. Apply rejects unknown IDs.

### Backup

1. Download full backup.
2. Inspect SQLite and uploads.
3. Restore in isolated test project.
4. Confirm login and data.

## Success metrics during manual testing

- capture under 30 seconds manually
- task/activity distinction rarely ambiguous
- field usage is meaningful
- dashboard maintenance does not become a second job
- timebox completion and reschedule behavior can be observed
