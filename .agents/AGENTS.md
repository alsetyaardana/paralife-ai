# Ringkasan Eksekutif: Manajemen Vibe Coding (Agentic Engineering)

## 1. Pergeseran Paradigma (Konsep Utama)
- **Bukan Otomatisasi Buta**: Vibe coding modern adalah Agentic Engineering. Pengguna adalah Arsitek; agen AI adalah eksekutor penulisan sintaks dan boilerplate.
- **Pengambil Keputusan**: Kendali arsitektur, keamanan, dan logika sistem mutlak berada di tangan pengguna. Agen AI dilarang mengubah keputusan arsitektural dasar tanpa persetujuan eksplisit.

## 2. Manajemen Git & Lingkungan Uji
- **Isolasi Eksperimen**: Gunakan mode Worktree atau branch terisolasi pada Git untuk concept testing agar codebase stabil tidak tercemar.
- **Micro-Commits & Diff Review**: Terapkan commit secara agresif setiap ada progres fungsional. Selalu validasi diff baris demi baris.
- **Fungsi Validasi**: Gunakan interaksi dua arah (seperti `/grill-me`) agar AI memvalidasi pemahamannya sebelum menulis kode.

## 3. Struktur Direktori & Direktif AI
- **Feature-Based Structure**: Menggunakan arsitektur `features/` untuk memisahkan domain. (Lihat `rules/architecture.md`).
- **Folder .agents**: Folder ini adalah "buku pedoman sentral" (Anda sedang membacanya). Baca dan pahami semua file `.md` di dalam direktori `rules/` sebelum mulai koding.

## 4. Pengendalian Konteks & Dokumentasi
- **Manajemen Context Window**: Batasi jumlah file yang dianalisis oleh AI. Hanya memindai dan memodifikasi file yang 100% relevan dengan fitur yang sedang dikerjakan.
- **Living Documentation**: Agen AI WAJIB memperbarui dokumentasi teknis secara real-time setelah merampungkan sebuah modul (sebagai bentuk manajemen pengetahuan yang berkelanjutan).
