Proyek ini menggunakan "Feature-Based Structure" (Struktur Berbasis Fitur).

1. **Isolasi Fitur**: Jangan mencampur logika beda fitur. Semua file (router API, UI, logika bisnis) untuk sebuah domain harus berada dalam folder `features/{nama_fitur}/`.
2. **Layering Eksternal**: JANGAN PERNAH menaruh logika query database atau pemanggilan API eksternal langsung di dalam file UI/Antarmuka (termasuk Vanilla JS).
3. **Core Services**: Semua koneksi eksternal dan inti aplikasi harus dipanggil melalui layer `core/` atau `shared/` (atau file *services* terpisah).
