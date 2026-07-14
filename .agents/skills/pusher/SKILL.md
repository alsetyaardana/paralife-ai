---
name: pusher
description: SOP deployment ke server production Paralife AI. Aktif ketika task menyebut deploy, push ke server, naik ke production, rilis, atau release. Mencakup backup otomatis, perbandingan database, dan pembuatan laporan.
---

# Skill: Pusher - Deploy to Production

Deployment requires explicit owner authorization; repository push is not deployment.

1. Confirm clean source, approved scope, deployed commit/image, Compose project/override, network aliases, and rollback target.
2. Before replacement, create a SQLite online backup plus upload copy in the permanent host backup directory. Verify integrity, foreign keys, hashes, counts, and external persistence. Retain the current image.
3. Review migrations on a database copy. Run complete backend/frontend/dependency gates and isolated Docker verification.
4. Render generic Compose and production override. Preserve `proxy-net` aliases `paralife-ai` and `app`; never deploy from the dirty old checkout.
5. Only after authorization, build/recreate the intended service.
6. Verify local/public health, auth, counts, attachments, React assets, Notes 410, API JSON 404, headers, logs, and routing.
7. Record source, image, backup/hash, migrations, verification, and limitations.

Never run `docker compose down -v`, restore a local database into production, invoke production n8n as a test, or use `git checkout HEAD~1` as rollback. Follow deployment recovery docs.
