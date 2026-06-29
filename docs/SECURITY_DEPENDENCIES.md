# Security Dependencies

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: Ready for Container Security Verification

---

## 1. Current Security Concern

The Owner reported the following CVEs from Wazuh CTI:

| CVE | Concern | Repository mitigation |
|---|---|---|
| CVE-2026-39892 | `cryptography` buffer overflow risk | `source/requirements.txt` pins `cryptography==46.0.7` |
| CVE-2026-7210 | Python bundled Expat/XML DoS risk | `source/Dockerfile` targets `python:3.13.14-slim`; container must verify patched Python and Expat >= 2.8.0 |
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

The application currently has no `tarfile`, `extract`, or `extractall` usage in `source/app`.

If future code needs to process tar archives:

- Do not call `TarFile.extract()` or `TarFile.extractall()` on untrusted archives without a safe filter.
- Use Python's extraction filter support where available.
- Reject absolute paths, parent traversal (`..`), drive-prefixed paths, symlink escapes, and hardlink escapes.
- Extract only into a controlled application-owned temporary directory.
- Keep archive extraction out of request handlers unless bounded by size, count, and timeout limits.

This is required because CVE-2007-4559 is primarily mitigated by safe application extraction behavior, not only by dependency upgrades.

---

## 4. Verification Performed

Performed on 2026-06-29:

| Check | Result |
|---|---|
| Runtime dependencies install from `source/requirements.txt` | Passed in local `.venv` |
| Development dependencies install from `source/requirements-dev.txt` | Passed in local `.venv` |
| Local `.venv` Python runtime | `3.12.13` |
| Local `.venv` `pyexpat.EXPAT_VERSION` | `expat_2.7.4`; local environment is not sufficient for CVE-2026-7210 verification |
| Local `.venv` `cryptography.__version__` | `46.0.7` |
| Python compileall for `source/app` | Passed |
| Test suite | Passed; `93 passed` with test DB/upload paths under `scratch` |
| Docker CLI availability | Not available in this Codex environment |
| Docker build | Not verified; required for CVE-2026-7210 verification |
| Container `python --version` | Not verified; must report Python `3.13.14` |
| Container `pyexpat.EXPAT_VERSION` | Not verified; must report Expat `>= 2.8.0` |
| Container `cryptography.__version__` | Not verified; must report `>= 46.0.7` |

---

## 5. Deployment Verification Notes

After dependency changes, verify with:

- `python --version` in the built container.
- `python -c "import pyexpat; print(pyexpat.EXPAT_VERSION)"` in the built container.
- `python -c "import cryptography; print(cryptography.__version__)"`
- Python compile/test suite after dependencies are installed.
- Container rebuild using the updated `source/Dockerfile`.

Do not claim CVE-2026-7210 as fully verified until container verification confirms Python `3.13.14` and Expat `>= 2.8.0`.
