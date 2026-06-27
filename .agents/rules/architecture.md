## Arsitektur: Feature-Based Structure

Proyek ini menggunakan **Feature-Based Architecture** — satu domain bisnis = satu folder terisolasi.

### Hirarki Folder (Wajib Dipatuhi)

```
app/
├── core/           ← Modul fondasi: config, db, auth, crypto, schema, helpers, serializers, migrations, attachments
├── features/       ← Domain bisnis — masing-masing terisolasi
│   ├── ai/
│   ├── ardfinance/
│   ├── ardspace/
│   ├── backup/
│   ├── files/
│   ├── notes/
│   ├── tools/
│   └── workspace/
├── models.py       ← Satu-satunya definisi schema database (SQLAlchemy)
├── main.py         ← Entry point: include_router saja, TIDAK ada logika bisnis
└── cli.py          ← CLI admin: create-admin, reset-password, list-users
```

### Aturan Keras Arsitektur

1. **Isolasi Fitur**: JANGAN mencampur logika dari domain berbeda dalam satu file.
2. **Layering Eksternal**: DILARANG menaruh query SQL atau pemanggilan API eksternal langsung di file HTML/JS/template.
3. **Core Layer**: Semua koneksi DB, auth, dan util dipanggil via `app.core.*`.
4. **Models**: Semua model SQLAlchemy harus didefinisikan di `app/models.py` — tidak boleh di file lain.
5. **main.py bersih**: `main.py` hanya boleh berisi `app.include_router()`, middleware, lifespan, dan route HTML dasar (`/`, `/login`, `/logout`, `/health`).
6. **DILARANG membuat file baru** di root `app/` kecuali ada persetujuan eksplisit Arsitek.
