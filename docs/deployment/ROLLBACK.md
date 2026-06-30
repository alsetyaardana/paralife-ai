# Rollback

Last updated: 2026-06-30

Rollback tag before redesign consolidation:

```bash
legacy/pre-redesign-main
```

## Source Rollback

```bash
git fetch --tags origin
git checkout legacy/pre-redesign-main
docker compose -f backend/compose.yaml build
docker compose -f backend/compose.yaml up -d
curl -fsS http://127.0.0.1:8380/health
```

## Data Rollback

Use `docs/deployment/BACKUP_RESTORE.md`. Never delete production volumes before a verified backup exists.

## Notes

- Rollback does not configure DNS or TLS.
- Rollback does not restore external AI provider state.
- If schema migrations have already run, restore the matching database backup instead of assuming older code can read newer schema safely.
