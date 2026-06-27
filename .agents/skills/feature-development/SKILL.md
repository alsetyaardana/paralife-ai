---
name: feature-development
description: Panduan menambah fitur baru, membuat endpoint API, membuat router baru, atau mengembangkan logika bisnis baru pada aplikasi Paralife AI dengan arsitektur feature-based FastAPI.
---

# Skill: Feature Development — Paralife AI

Skill ini aktif ketika task melibatkan penambahan fitur baru, pembuatan endpoint baru, atau perubahan logika bisnis pada proyek **Paralife AI**.

## Arsitektur Wajib

Proyek ini menggunakan **Feature-Based Architecture**. Setiap domain bisnis diisolasi ke dalam folder masing-masing.

```
source/
└── app/
    ├── core/           ← Modul dasar (auth, config, db, schema, helpers)
    ├── features/       ← Domain bisnis (SATU fitur = SATU folder)
    │   ├── ai/
    │   ├── ardfinance/
    │   ├── ardspace/
    │   ├── backup/
    │   ├── files/
    │   ├── notes/
    │   ├── tools/
    │   └── workspace/
    ├── models.py       ← Satu-satunya sumber kebenaran schema DB
    ├── main.py         ← Entry point (include_router saja, bukan logika)
    └── cli.py          ← CLI admin
```

## SOP Membuat Fitur Baru

### Langkah 1: Buat folder fitur
```
app/features/{nama_fitur}/
    __init__.py
    router.py       ← Endpoint HTTP (FastAPI APIRouter)
    service.py      ← (Opsional) Logika bisnis kompleks
```

### Langkah 2: Struktur `router.py`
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

### Langkah 3: Daftarkan di `main.py`
```python
from app.features.nama_fitur.router import router as nama_fitur_router
app.include_router(nama_fitur_router)
```

### Langkah 4: Jika butuh schema baru
Tambahkan di `app/core/schemas.py`:
```python
class NamaSchema(BaseModel):
    field: str
    ...
```

### Langkah 5: Jika butuh serializer baru
Tambahkan fungsi di `app/core/serializers.py`.

## Aturan Keras

- **DILARANG** menaruh logika SQL langsung di dalam `main.py`.
- **DILARANG** membuat file baru di root `app/` kecuali `models.py`, `main.py`, `cli.py`.
- **DILARANG** menginstal library pihak ketiga baru tanpa izin eksplisit Arsitek.
- Semua model data **WAJIB** dideklarasikan di `app/models.py`.
- Semua dependency injection auth menggunakan `Depends(require_session)`.
