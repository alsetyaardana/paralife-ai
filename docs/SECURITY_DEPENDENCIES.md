# Dependency Security

Last verified: 2026-07-14 final repository inspection.

## Python

Runtime dependencies are pinned in `backend/requirements.txt`; test tooling is in `backend/requirements-dev.txt`. FastAPI, Pydantic, Uvicorn, SQLAlchemy, python-multipart, Argon2, pydantic-settings, httpx, cryptography, markdown-it-py, and openpyxl are directly used. Pydantic is intentionally explicit rather than relying on FastAPI's transitive dependency.

Canonical checks:

```bash
cd backend
python -m pip check
pip-audit -r requirements.txt
```

## Frontend

Runtime packages are React, React DOM, React Router, and Lucide React. Build/test/lint dependencies are declared under `devDependencies`. Vite was upgraded during the final audit to resolve development-server advisories; the unused coverage plugin was removed.

Canonical checks:

```bash
cd web
npm ci
npm ls --depth=0
npm audit
npm audit --omit=dev
```

Do not run broad automated major upgrades without reviewing build/runtime compatibility. A vulnerability-driven toolchain upgrade must pass lint, typecheck, tests, and production build before merge.
