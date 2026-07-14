# Repository Structure

Last updated: 2026-06-30
Branch: feature/web-redesign-prep
Status: REPOSITORY STRUCTURE VERIFIED

---

## Directory Tree

```
Paralife/
├── android/                    ← Kotlin/Jetpack Compose native app
│   ├── app/                    ← App module (Kotlin sources, resources)
│   ├── gradle/                 ← Gradle wrapper + version catalog
│   ├── build.gradle.kts
│   ├── settings.gradle.kts
│   └── README.md
│
├── web/                        ← React 18 + Vite 5 + TypeScript SPA
│   ├── src/                    ← Application source
│   ├── public/                 ← Static assets (favicon, sample files)
│   ├── index.html
│   ├── vite.config.ts          ← Build: outDir ../backend/app/static/web-app/
│   ├── package.json
│   └── vitest.config.ts
│
├── backend/                    ← FastAPI + SQLAlchemy + SQLite (formerly source/)
│   ├── app/
│   │   ├── main.py             ← FastAPI entry point; serves /app SPA route
│   │   ├── models.py           ← Single-source ORM schema
│   │   ├── cli.py              ← Admin CLI (create-admin, reset-password)
│   │   ├── core/               ← Auth, config, database, crypto, helpers
│   │   ├── features/           ← Domain routers (workspace, finance, ardspace, etc.)
│   │   ├── static/
│   │   │   ├── web-app/        ← Built React SPA (gitignored, output of npm run build), served at /app
│   │   │   └── app-v1.2.css    ← Stylesheet for the retained Jinja pages below (login, public notes)
│   │   └── templates/          ← Jinja templates, isolated from the React SPA:
│   │                              login.html (non-JS /login fallback), public_notes.html /
│   │                              public_note.html (public "Ardnotes" pages). The old
│   │                              app-v1.2.js + dashboard.html vanilla-JS dashboard was dead code
│   │                              (unreferenced by any route) and was removed — see
│   │                              docs/security/WEB_SECURITY_AUDIT.md.
│   ├── data/
│   │   ├── paralife-ai.db      ← Runtime database (gitignored)
│   │   ├── backups/            ← Pre-deploy DB backups (gitignored via *.db)
│   │   └── uploads/            ← User-uploaded files (gitignored; .gitkeep tracked)
│   ├── tests/                  ← pytest test suite (176 tests)
│   ├── version/                ← Legacy release archive
│   ├── .env.example            ← Config template (copy → .env, never commit .env)
│   ├── Dockerfile
│   ├── compose.yaml            ← Docker Compose for production
│   ├── requirements.txt
│   └── requirements-dev.txt
│
├── docs/                       ← Project documentation
│   ├── android/                ← Android handoff, decisions, architecture
│   ├── finance/                ← Finance domain discovery and runbooks
│   ├── migration/              ← Production migration records
│   ├── repository/             ← THIS FILE; workspace structure docs
│   └── web/                    ← Web client state, architecture, redesign scope
│
├── design/                     ← Approved design references (read-only)
│   ├── favicon/                ← Source favicon files (ico, png, manifest)
│   └── stitch/
│       ├── android/            ← Android screen mockups
│       └── web/                ← Web screen mockups (tracked)
│
├── .agents/                    ← AI engineering guidelines
│   ├── AGENTS.md               ← Primary agent handbook
│   ├── PATCH_NOTES.md
│   ├── rules/                  ← Architecture, tech-stack, data-handling rules
│   └── skills/                 ← Domain skills (database-schema, pusher, testing, etc.)
│
├── .github/                    ← (Reserved for CI/CD workflows when needed)
│
├── .gitignore
├── CLAUDE.md                   ← Claude Code project instructions
├── LICENSE
└── README.md
```

---

## Runtime Data (Not Source-Controlled)

| Location | Purpose | Status |
|---|---|---|
| `backend/data/paralife-ai.db` | Local dev database | gitignored |
| `backend/data/backups/` | Pre-deploy snapshots | gitignored (*.db) |
| `backend/data/uploads/` | User file uploads | gitignored; `.gitkeep` tracked |
| `backend/app/static/web-app/` | Built React SPA | gitignored; reproduced by `npm run build` |
| `data-paralife-production/` | Read-only production export | gitignored |
| `scratch/` | Migration scripts, test DBs | gitignored |
| `backend/.env` | Local environment secrets | gitignored |

---

## Local Development Commands

### Backend
```bash
cd backend
# First time: copy and edit .env
cp .env.example .env

# Start server
../.venv/Scripts/python.exe -m uvicorn app.main:app --port 8000 --reload

# Run tests
../.venv/Scripts/python.exe -m pytest tests/ -v
```

### Web
```bash
cd web
npm install
npm run dev        # dev server on port 5173, proxies /api to :8000
npm run build      # outputs to ../backend/app/static/web-app/
npm run test       # Vitest
```

### Android
```bash
cd android
./gradlew build
./gradlew test
```

---

## Key Path References

| Reference | Path |
|---|---|
| Vite build output | `backend/app/static/web-app/` |
| Backend entry point | `backend/app/main.py` |
| ORM models | `backend/app/models.py` |
| Finance router | `backend/app/features/ardfinance/router.py` |
| Backend tests | `backend/tests/` |
| Docker compose | `backend/compose.yaml` |
| Production DB | `/app/data/paralife-ai.db` (Docker volume) |

---

## Rename History

`source/` was renamed to `backend/` on 2026-06-30 (M21.2) via `git mv source backend`.

All internal references updated:
- `web/vite.config.ts` build outDir
- `.gitignore` upload and web-app ignore paths
- `.agents/` handbook and skills
- `docs/` all references
- `README.md`

The `.env` file's `DATABASE_PATH` intentionally points to the main project database
(`C:/Users/Admin/Documents/Paralife AI/source/data/paralife-ai.db`) — that path
refers to the **main branch**, which has not been renamed.
