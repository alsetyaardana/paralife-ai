---
name: n8n-integration
description: Kontrak integrasi antara Paralife AI dan n8n webhook. Aktif ketika task menyebut n8n, webhook, publish blog, unpublish, atau integrasi otomasi eksternal.
---

# Skill: n8n Integration — Paralife AI

## ⚡ PROSEDUR EKSEKUSI (Wajib Diikuti Urutan Ini)

Setiap kali task melibatkan integrasi n8n atau webhook:

### LANGKAH 1 — Identifikasi Jenis Task
- **Publish blog** → cek `app/features/notes/router.py` fungsi `publish_note()`
- **Unpublish blog** → cek `app/features/notes/router.py` fungsi `unpublish_note()`
- **Ubah konfigurasi webhook** → cek `app/features/ai/router.py` dan `app/core/schemas.py`
- **AI capture/plan** → cek `app/features/ai/service.py`

### LANGKAH 2 — Verifikasi Konfigurasi Webhook
Pastikan kedua field ini selalu diisi bersamaan (sudah diperbaiki di router):
```python
row.publish_content_webhook_url = payload.ardnotes_blog_webhook_url.strip()
row.publish_image_webhook_url   = payload.ardnotes_blog_webhook_url.strip()
```

### LANGKAH 3 — Test Integrasi
Gunakan n8n UI → aktifkan listener webhook sebelum melakukan test publish dari aplikasi.
- Batas timeout: `AI_TIMEOUT_SECONDS` (default 60 detik)
- Pastikan gunakan **mode test** n8n, bukan production trigger

### LANGKAH 4 — Update PATCH_NOTES.md (WAJIB)
```markdown
## [YYYY-MM-DD] — Nama Perubahan Integrasi

### 🔧 Bugfix / 🏗️ Feature
- Webhook: [URL yang terdampak]
- Perubahan: [deskripsi]
- File: `app/features/notes/router.py` atau `app/features/ai/router.py`
```

---

## Daftar Webhook Aktif

| Fungsi | Field DB (`ai_settings`) | URL Aktif |
|---|---|---|
| Publish konten blog | `publish_content_webhook_url` | `https://n8n.alindra.my.id/webhook/management-blog` |
| Upload gambar blog | `publish_image_webhook_url` | (selalu sama dengan konten) |
| AI Capture | `capture_webhook_url` | Dikonfigurasi via Settings UI |
| AI Plan Day | `plan_webhook_url` | Dikonfigurasi via Settings UI |

---

## Kontrak Payload

### Publish Blog
```json
{
  "action": "publish",
  "slug": "judul-artikel-slug",
  "title": "Judul Artikel",
  "entry_type": "public_blog",
  "content": "Konten markdown...",
  "keywords": "keyword1,keyword2",
  "note_date": "2026-06-27",
  "image_urls": ["https://...gambar1.jpg"]
}
```

### Unpublish Blog
```json
{
  "action": "unpublish",
  "slug": "judul-artikel-slug",
  "image_filenames": ["1-judul-artikel-slug.jpg"]
}
```
