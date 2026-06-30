# Security Dependencies

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: Ready for Container Security Verification

---

## 1. Current Security Concern

The Owner reported the following CVEs from Wazuh CTI:

| CVE | Concern | Repository mitigation |
|---|---|---|
| CVE-2026-39892 | `cryptography` buffer overflow risk | `backend/requirements.txt` pins `cryptography==46.0.7` |
| CVE-2026-7210 | Python bundled Expat/XML DoS risk | `backend/Dockerfile` targets `python:3.13.14-slim`; container must verify patched Python and Expat >= 2.8.0 |
| CVE-2007-4559 | `tarfile` path traversal on unsafe extraction | No current app code uses `tarfile`; guardrail documented below |

---

## 2. Runtime Requirements

Production container runtime must use:

- Python `3.13.14`.
- Expat `2.8.0` or newer as reported by `pyexpat.EXPAT_VERSION`.
- `cryptography` `46.0.7` or newer.

Python `3.12.5` is not considered sufficient for this mitigation. Full CVE-2026-7210 mitigation requires a patched Python runtime and bundled Expat `>= 2.8.0`, verified inside the built container.

The Dockerfile is pinned to `python:3.13.14-slim` so rebuilds target the corrected runtime instead of an older vulnerable Python image.

---

## 3. Tarfile Guardrail

The application currently has no `tarfile`, `extract`, or `extractall` usage in `backend/app`.

If future code needs to process tar archives:

- Do not call `TarFile.extract()` or `TarFile.extractall()` on untrusted archives without a safe filter.
- Use Python's extraction filter support where available.
- Reject absolute paths, parent traversal (`..`), drive-prefixed paths, symlink escapes, and hardlink escapes.
- Extract only into a controlled application-owned temporary directory.
- Keep archive extraction out of request handlers unless bounded by size, count, and timeout limits.

This is required because CVE-2007-4559 is primarily mitigated by safe application extraction behavior, not only by dependency upgrades.

---

## 4. Verification Performed

### 2026-06-29 (original)

| Check | Result |
|---|---|
| Runtime dependencies install from `backend/requirements.txt` | Passed in local `.venv` |
| Development dependencies install from `backend/requirements-dev.txt` | Passed in local `.venv` |
| Local `.venv` Python runtime | `3.12.13` |
| Local `.venv` `pyexpat.EXPAT_VERSION` | `expat_2.7.4`; local environment is not sufficient for CVE-2026-7210 verification |
| Local `.venv` `cryptography.__version__` | `46.0.7` |
| Python compileall for `backend/app` | Passed |
| Test suite | Passed; `93 passed` with test DB/upload paths under `scratch` |
| Docker CLI availability | Not available in this Codex environment |
| Docker build | Not verified; required for CVE-2026-7210 verification |
| Container `python --version` | Not verified; must report Python `3.13.14` |
| Container `pyexpat.EXPAT_VERSION` | Not verified; must report Expat `>= 2.8.0` |
| Container `cryptography.__version__` | Not verified; must report `>= 46.0.7` |

### 2026-06-30 — Local dev migrated to Python 3.14 (Owner-initiated CVE mitigation)

Owner upgraded local development runtime from Python 3.10/3.12 to Python 3.14 due to CVE concerns in older Python versions.

| Check | Result |
|---|---|
| Local dev Python runtime | `3.14.6` (`pythoncore-3.14-64`) |
| Requirements install on Python 3.14 | Passed; all packages installed without errors |
| Backend startup | Passed; uvicorn starts and `/health` returns `{"status":"ok"}` |
| Test suite on Python 3.14 | Passed; `18 passed` |
| Known deprecation warning | `asyncio.iscoroutinefunction` deprecated in Python 3.14, used internally by FastAPI 0.115.12; emits 122 `DeprecationWarning` entries on test run. **No runtime failure.** Slated for removal in Python 3.16 — requires FastAPI upgrade before Python 3.16. |

**Local dev start commands (Windows, Python 3.14):**

```powershell
# Backend
cd "C:\Users\Admin\Documents\Paralife AI\source"
C:\Users\Admin\AppData\Local\Python\pythoncore-3.14-64\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000

# Frontend (separate terminal)
cd "C:\Users\Admin\Documents\Paralife Android Worktree\web"
npm run dev -- --host
```

Production container target remains `python:3.13.14-slim` (Dockerfile). The local dev Python 3.14 upgrade does not affect the production Dockerfile.

---

## 5. Deployment Verification Notes

After dependency changes, verify with:

- `python --version` in the built container.
- `python -c "import pyexpat; print(pyexpat.EXPAT_VERSION)"` in the built container.
- `python -c "import cryptography; print(cryptography.__version__)"`
- Python compile/test suite after dependencies are installed.
- Container rebuild using the updated `backend/Dockerfile`.

Do not claim CVE-2026-7210 as fully verified until container verification confirms Python `3.13.14` and Expat `>= 2.8.0`.
