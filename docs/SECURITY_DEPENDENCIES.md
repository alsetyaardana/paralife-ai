# Security Dependencies

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: Dependency mitigation applied

---

## 1. Current Security Concern

The Owner reported the following CVEs from Wazuh CTI:

| CVE | Concern | Repository mitigation |
|---|---|---|
| CVE-2026-39892 | `cryptography` buffer overflow risk | `source/requirements.txt` pins `cryptography==46.0.7` |
| CVE-2026-7210 | Python bundled Expat/XML DoS risk | `source/Dockerfile` pins Python base image to `python:3.12.5-slim` |
| CVE-2007-4559 | `tarfile` path traversal on unsafe extraction | No current app code uses `tarfile`; guardrail documented below |

---

## 2. Runtime Requirements

Production container runtime must use:

- Python `3.12.5` or newer.
- `cryptography` `46.0.7` or newer.

The Dockerfile is pinned to `python:3.12.5-slim` so rebuilds do not silently use an older vulnerable Python 3.12 image.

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
| `cryptography` install from `source/requirements.txt` | Passed; local `.venv` reports `46.0.7` |
| Python runtime in local `.venv` | Passed; local `.venv` reports Python `3.12.13` |
| Python compileall for `source/app` | Passed |
| Test suite | Passed; `93 passed` with test DB/upload paths under `scratch` |
| Docker build | Not verified locally; Docker CLI is not available in this Codex environment |

---

## 5. Deployment Verification Notes

After dependency changes, verify with:

- `python --version` in the built container.
- `python -c "import cryptography; print(cryptography.__version__)"`
- Python compile/test suite after dependencies are installed.
- Container rebuild using the updated `source/Dockerfile`.
