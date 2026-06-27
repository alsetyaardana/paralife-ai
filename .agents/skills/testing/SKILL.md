---
name: testing
description: SOP lengkap untuk menjalankan test suite Paralife AI, setup environment pengujian, dan memahami struktur conftest. Aktif ketika task menyebut test, pytest, unit test, atau pengujian.
---

# Skill: Testing — Paralife AI

## ⚡ PROSEDUR EKSEKUSI (Wajib Diikuti Urutan Ini)

Setiap kali task melibatkan pengujian atau ada perubahan kode yang perlu divalidasi:

### LANGKAH 1 — Jalankan Full Test Suite
```powershell
cd "C:\Users\Admin\Documents\Paralife AI\source"
python -m pytest tests/ -v
```
Pastikan **18/18 passed**. Jika ada yang gagal, perbaiki dulu sebelum lanjut.

### LANGKAH 2 — Jika Ada Fitur Baru, Buat Test
Buat file `tests/test_{nama_fitur}.py` dengan mengikuti pola berikut:
```python
def test_nama_fungsi(client):
    r = client.post("/api/endpoint", json={"field": "value"})
    assert r.status_code == 200
    assert r.json()["field"] == "value"
```

### LANGKAH 3 — Jalankan Ulang Setelah Penambahan Test
```powershell
python -m pytest tests/ -v --tb=short
```

### LANGKAH 4 — Update PATCH_NOTES.md (WAJIB)
```markdown
## [YYYY-MM-DD] — Testing

### 🧪 Testing
- Total test: XX passed
- Test baru: `tests/test_{nama}.py` — [deskripsi apa yang diuji]
- Hasil: ✅ Semua passed / ❌ [sebutkan yang gagal dan solusinya]
```

---

## Cara Kerja Test Environment

| Aspek | Nilai |
|---|---|
| Database | SQLite **in-memory** (tidak menyentuh `paralife-ai.db` asli) |
| User test | `testuser` dibuat otomatis oleh `conftest.py` |
| Session | Login otomatis, cookie `paralife_ai_session` sudah diset |
| Import model | Selalu dari `app.models` |
| Import core | Selalu dari `app.core.*` |

## Perintah Berguna

```powershell
# Jalankan satu file test saja
python -m pytest tests/test_auth.py -v

# Jalankan dengan detail traceback
python -m pytest tests/ -v --tb=long

# Jalankan dan stop di error pertama
python -m pytest tests/ -v -x
```

## Aturan Penulisan Test Baru
1. Gunakan fixture `client` dari `conftest.py` — jangan buat koneksi DB sendiri.
2. Jangan hardcode data di test — gunakan payload yang realistis.
3. Setiap fitur baru **wajib** punya minimal 1 test endpoint utama.
