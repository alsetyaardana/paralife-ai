---
name: n8n-integration
description: Kontrak integrasi antara Paralife AI dan n8n webhook. Aktif ketika task menyebut n8n, webhook, publish blog, unpublish, atau integrasi otomasi eksternal.
---

# Skill: n8n Integration — Paralife AI

## Daftar Webhook yang Terkonfigurasi

| Fungsi | Field DB | Webhook yang dipakai |
|---|---|---|
| Publish konten blog | `publish_content_webhook_url` | `https://n8n.alindra.my.id/webhook/management-blog` |
| Upload gambar blog | `publish_image_webhook_url` | (sama dengan konten) |
| AI Capture | `capture_webhook_url` | Dikonfigurasi via Settings UI |
| AI Plan Day | `plan_webhook_url` | Dikonfigurasi via Settings UI |

> **Penting**: `publish_content_webhook_url` dan `publish_image_webhook_url` selalu disimpan dengan nilai yang sama saat user mengisi Webhook URL di Settings. Ini dikonfigurasi di `app/features/ai/router.py`.

---

## Kontrak Request — Publish Blog

**Endpoint Backend**: `POST /api/notes/{id}/publish`

**Payload yang dikirim ke n8n**:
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

## Kontrak Request — Unpublish Blog

**Endpoint Backend**: `POST /api/notes/{id}/unpublish`

**Payload yang dikirim ke n8n**:
```json
{
  "action": "unpublish",
  "slug": "judul-artikel-slug",
  "image_filenames": ["1-judul-artikel-slug.jpg"]
}
```

## Kontrak Request — Upload Gambar Blog

**Endpoint Backend**: `POST /api/notes/{id}/publish-images`

Gambar dikirim sebagai multipart stream ke webhook:
- Header: `X-Filename: {nama_file}`
- Body: binary image content

---

## Lokasi Kode Integrasi

| Komponen | File |
|---|---|
| Simpan konfigurasi webhook | `app/features/ai/router.py` |
| Logic publish/unpublish | `app/features/notes/router.py` |
| Model settings | `app/models.py` → `AISettings` |
| Schema input | `app/core/schemas.py` → `AISettingsPayload` |

---

## Aturan Pengujian n8n

- Gunakan **mode test** n8n (aktifkan webhook listener di UI n8n sebelum test).
- Endpoint unpublish **tidak menghapus postingan dari WordPress** secara otomatis — n8n yang mengatur logika tersebut.
- Batas timeout request ke n8n: `AI_TIMEOUT_SECONDS` (default 60 detik, dikonfigurasi via env).
