---
name: feature-development
description: Panduan menambah fitur baru, membuat endpoint API, membuat router baru, atau mengembangkan logika bisnis baru pada aplikasi Paralife AI dengan arsitektur feature-based FastAPI.
---

# Skill: Feature Development — Paralife AI

## ⚡ PROSEDUR EKSEKUSI (Wajib Diikuti Urutan Ini)

Setiap kali task melibatkan penambahan fitur atau endpoint baru, eksekusi langkah-langkah berikut **secara otomatis tanpa menunggu instruksi tambahan**:

### LANGKAH 1 — Pahami Scope
- Baca `app/models.py` untuk memahami model yang relevan
- Baca `app/core/schemas.py` untuk schema input yang sudah ada
- Baca `app/features/{domain}/router.py` jika fitur masuk ke domain yang sudah ada

### LANGKAH 2 — Buat/Update File Fitur
Jika domain baru → buat folder `app/features/{nama}/` dengan:
```
__init__.py   (kosong)
router.py     (APIRouter dengan endpoint)
service.py    (opsional, jika logika bisnis kompleks)
```

Template `router.py`:
```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ...core.database import get_db
from ...core.auth import require_session
from ...core.schemas import NamaSchema
from ...models import NamaModel

router = APIRouter()

@router.get("/api/nama-fitur")
def list_items(db: Session = Depends(get_db), _=Depends(require_session)):
    ...
```

### LANGKAH 3 — Daftarkan Router di main.py
```python
from app.features.nama_fitur.router import router as nama_fitur_router
app.include_router(nama_fitur_router)
```

### LANGKAH 4 — Jalankan Test Suite
```powershell
cd "C:\Users\Admin\Documents\Paralife AI\source"
python -m pytest tests/ -v
```
Pastikan **semua test lama masih hijau** sebelum melanjutkan.

### LANGKAH 5 — Tulis Test Baru (Wajib)
Tambahkan minimal 1 test untuk endpoint utama fitur baru di `tests/`.

### LANGKAH 6 — Update PATCH_NOTES.md (WAJIB, Jangan Dilewati)
Tambahkan entri baru di `.agents/PATCH_NOTES.md`:
```markdown
## [YYYY-MM-DD] — Nama Fitur

### 🏗️ Feature
- Deskripsi fitur yang ditambahkan
- File baru: `app/features/{nama}/router.py`
- Endpoint baru: `GET/POST /api/...`
```

---

## Aturan Arsitektur

| Aturan | Detail |
|---|---|
| Isolasi fitur | Jangan campur logika beda domain |
| Models | Selalu di `app/models.py` — tidak boleh di tempat lain |
| Schema | Selalu di `app/core/schemas.py` |
| Serializer | Fungsi format dict di `app/core/serializers.py` |
| main.py | Hanya `include_router()` — tidak ada logika bisnis |
| Library baru | DILARANG tanpa izin eksplisit Arsitek |
