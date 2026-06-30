# 07 — AI Stage 2 and n8n

## Prinsip

Kendali adalah source of truth.

n8n menangani:

- workflow orchestration
- LLM call
- Google Calendar credential
- calendar availability
- notifications atau Telegram di masa depan

AI tidak boleh langsung menulis tanpa preview dan approval pengguna.

## AI Capture

Flow:

```text
Natural language input
→ Kendali mengirim context
→ n8n + LLM menghasilkan structured draft
→ Kendali menampilkan preview
→ user approve/edit
→ Kendali commit
```

AI boleh menyarankan:

- module
- entity type
- title
- category
- project
- work/activity type
- quadrant
- date/time
- estimate
- notes

AI tidak boleh:

- membuat category baru tanpa approval
- membuat project baru tanpa approval
- menghapus data
- menyimpan hasil ambigu
- mengarang ID

Input confidence rendah harus menjadi proposal/Inbox, bukan commit otomatis.

## Plan My Day

Flow:

```text
active open items
+ working hours
+ user preferences
+ Google Calendar busy slots
→ deterministic free slots
→ AI semantic matching
→ proposal
→ approval
→ update Kendali
→ optional calendar event
```

Rule keras ditangani kode/n8n:

- bentrok kalender
- durasi slot
- jam kerja
- lunch/buffer
- deadline
- done item exclusion

AI menangani:

- kecocokan task dengan energi/konteks
- batching
- urutan sebelum meeting
- splitting task besar
- alasan rekomendasi

## Context yang dikirim

- existing categories
- active projects
- active tasks/activities
- deadline
- quadrant
- estimate
- current timeboxes
- timezone Asia/Jakarta

Done items tidak boleh masuk context Plan My Day.

## Google Calendar

Credential tetap hanya di n8n.

Kendali sebaiknya menyimpan `calendar_event_id` setelah integrasi stabil untuk mencegah duplikasi dan mendukung reschedule.

## Security

- bearer token terenkripsi di SQLite
- webhook URL divalidasi
- no secret in frontend
- outbound timeout
- response schema validation
