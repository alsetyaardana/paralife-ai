# Prompt Awal untuk Codex

Kamu sedang mengembangkan **Kendali**, personal operating system single-user milik Alindra.

Gunakan folder `source/` sebagai satu-satunya baseline source code. Jangan membangun ulang aplikasi dari nol dan jangan mengambil prototype lama sebagai production source.

Sebelum mengubah kode:

1. Baca seluruh dokumen dalam folder `source/docs/`.
2. Jalankan pemeriksaan syntax Python dan JavaScript secara berimbang.
3. Pelajari model SQLAlchemy, route FastAPI, dan kontrak frontend saat ini.
4. Identifikasi kebutuhan migrasi SQLite sebelum mengubah schema.
5. Buat backup dan prosedur rollback.
6. Jangan pernah menjalankan `docker compose down -v`.
7. Jangan mengubah atau menulis secret production.
8. Jangan menghapus fitur yang sudah stabil untuk menyederhanakan implementasi.
9. Selalu bungkus event binding JS dan manipulasi DOM ke dalam pengecekan kondisional (`if (el)`) untuk menghindari *null pointer error* pada elemen yang dirender secara dinamis.
10. Terapkan *cache-busting* (misal `?v=[versi]`) di HTML setiap kali memodifikasi aset statis JS/CSS agar CDN (Cloudflare) dan *browser* tidak tertahan pada cache lama.

## Invariant produk yang tidak boleh dilanggar

- `Category` adalah area/konteks kerja, bukan jenis pekerjaan.
- `Project` adalah outcome multi-step.
- `Task` selalu merupakan langkah di bawah Project.
- `Activity` adalah pekerjaan standalone tanpa child task.
- Item `done` tidak tampil di Eisenhower, Fokus Hari Ini, Timebox aktif, overdue aktif, atau proposal AI Plan My Day.
- Item `done` tetap terlihat di Daftar sebagai histori.
- Quadrant tidak dihapus ketika item selesai.
- Kendali adalah source of truth; n8n dan Google Calendar adalah integration layer.
- AI hanya membuat proposal. Penyimpanan/perubahan jadwal wajib melalui approval pengguna.
- Workspace dan Ardspace memakai mesin task yang sama tetapi data terpisah.
- Ardnotes tidak boleh dicampur ke tabel task.

## Prioritas V2

1. Stabilitas dan test coverage.
2. Penyempurnaan klasifikasi Category / Project / Activity / Work Type.
3. Optional `related_project_id` untuk Activity.
4. AI Capture melalui n8n.
5. AI Plan My Day + Google Calendar.
6. UX quick capture dan approval.
7. Baru sesudah flow stabil: recurring task dan mobile widget.

## Cara bekerja

Kerjakan satu milestone kecil per perubahan. Untuk setiap milestone berikan:

- analisis perubahan
- daftar file yang diubah
- migration plan
- test yang ditambah
- command build/recreate
- rollback plan
- risiko data

Jangan melakukan refactor besar bersamaan dengan penambahan fitur.
