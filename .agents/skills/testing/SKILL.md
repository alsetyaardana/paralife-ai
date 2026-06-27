---
name: testing
description: SOP lengkap untuk menjalankan test suite Paralife AI, setup environment pengujian, dan memahami struktur conftest. Aktif ketika task menyebut test, pytest, unit test, atau pengujian.
---

# Skill: Testing — Paralife AI

## Setup Environment Testing

### Prasyarat
Pastikan berada di direktori `source/`:
```powershell
cd "C:\Users\Admin\Documents\Paralife AI\source"
```

Pastikan virtual environment aktif (jika ada):
```powershell
.\venv\Scripts\Activate
```

### Menjalankan Semua Test
```powershell
python -m pytest tests/ -v
```

### Menjalankan Test Spesifik
```powershell
python -m pytest tests/test_auth.py -v
python -m pytest tests/test_workspace.py -v
python -m pytest tests/test_backup.py -v
python -m pytest tests/test_ai_apply.py -v
```

---

## Struktur Test Suite

```
tests/
├── conftest.py          ← Setup DB in-memory + client + auto-login
├── test_auth.py         ← Login, logout, session management
├── test_workspace.py    ← CRUD projects, tasks, activities, categories
├── test_backup.py       ← Export JSON & ZIP backup
└── test_ai_apply.py     ← Endpoint AI apply
```

## Cara Kerja `conftest.py`

- Menggunakan **SQLite in-memory** (`sqlite:///`) agar test terisolasi dan tidak merusak database lokal.
- Otomatis membuat semua tabel via `Base.metadata.create_all`.
- Otomatis membuat user `testuser` dan melakukan login sehingga semua test sudah dalam kondisi terautentikasi.
- **Session cookie** menggunakan `paralife_ai_session` (bukan `kendali_session`).

## Penting: Aturan Penulisan Test Baru

1. **Jangan pernah** menyentuh file `data/paralife-ai.db` dalam test — selalu gunakan fixture `client` dari `conftest.py`.
2. Import model selalu dari `app.models`, bukan dari lokasi lain.
3. Import core selalu dari `app.core.*`.
4. Jika menambahkan fitur baru, **wajib** tambahkan minimal 1 test untuk endpoint utamanya.

## Contoh Test Endpoint Baru

```python
def test_create_item(client):
    r = client.post("/api/nama-fitur", json={"field": "value"})
    assert r.status_code == 200
    assert r.json()["field"] == "value"
```
