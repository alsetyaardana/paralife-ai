# Paralife AI 🧠

**Personal OS Command Center & Second Brain System**

Paralife AI adalah sistem operasi pribadi (Personal OS) berbasis kecerdasan buatan yang dirancang khusus untuk manajemen waktu, tugas, rutinitas, pencatatan (Zettelkasten), dan manajemen finansial dalam satu ekosistem yang terpusat. 

Proyek ini telah mencapai status **V1 Final** dan sedang bertransisi menuju V2 dengan penerapan standar arsitektur kelas *enterprise*.

---

## 🚀 Fitur Utama (V1 Final)
- **Command Day**: Eksekusi harian cerdas dengan konsep *Timeboxing*.
- **Workspace**: Manajemen berbasis **PARA Method** (Projects, Areas, Resources, Archives).
- **Ardnotes**: Sistem Zettelkasten untuk *Fleeting Notes* dan *Literature Notes*.
- **Focus Timer**: Manajemen waktu berbasis blok waktu untuk *deep work*.
- **AI Assist**: Fitur AI cerdas (mendukung Gemini & DeepSeek) untuk klasifikasi dan perencanaan otomatis.

---

## 🏗️ Arsitektur & Teknologi

Sistem ini menganut standar **Agentic Engineering (Vibe Coding)** dan **Feature-Based Structure**. Kami menolak pendekatan monolitik tradisional untuk memastikan isolasi konteks yang sempurna bagi agen AI yang mengembangkan sistem ini.

- **Backend**: Python (FastAPI, SQLAlchemy, SQLite)
- **Frontend**: Vanilla JS (Modern ES Modules), HTML5, CSS Murni (Tanpa *Tailwind/Framework*)
- **Deployment**: Dockerized (cek `backend/compose.yaml`)
- **Pusat Komando AI**: Semua aturan pengembangan, *tech-stack*, dan *zero-trust security* dikunci di dalam direktori `.agents/`.

---

## 🛠️ Instalasi & Setup (Docker)

1. **Persyaratan**: Pastikan Docker & Docker Compose sudah terinstal di server/komputer Anda.
2. **Kloning Repositori**:
   ```bash
   git clone https://github.com/alsetyaardana/paralife-ai.git
   cd paralife-ai
   ```
3. **Jalankan Skrip Instalasi**:
   Kami telah menyediakan skrip otomatis untuk menghasilkan *Secret Key* dan membangun *image* Docker.
   ```bash
   cd backend
   bash setup-docker.sh
   ```
4. **Buat Akun Admin**:
   Sesuai instruksi dari skrip di atas, jalankan perintah ini sebelum menjalankan server:
   ```bash
   docker compose run --rm paralife-ai python -m app.cli create-admin --username [nama_anda]
   ```
5. **Jalankan Server**:
   ```bash
   docker compose up -d
   ```
   Aplikasi akan berjalan di `http://localhost:8000`.

---

## 🔒 Keamanan (Zero Trust)
- **Tidak Boleh Ada Kredensial Hardcoded**: Seluruh token, rahasia, dan kredensial AI disimpan di `.env` lokal atau dienkripsi secara aman ke dalam database SQLite.
- File `.env` tidak pernah dikomit ke repositori.

---
*Dikembangkan dengan pendekatan Agentic Engineering untuk eksekusi yang sempurna.*
