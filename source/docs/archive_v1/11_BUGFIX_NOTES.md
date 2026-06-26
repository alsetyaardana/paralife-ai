# Bugfix Notes - Release V1

Dokumen ini mencatat berbagai perbaikan *bug* dan konfigurasi yang dilakukan selama proses stabilisasi *release* V1 ke *production* (`hub.alindra.my.id`).

## 1. Perbaikan Akses Jaringan (Cloudflare Tunnel)
- **Masalah:** Aplikasi menampilkan "Failed to connect" / 502 Bad Gateway saat diakses via domain Production.
- **Penyebab:** Pada file `compose.yaml`, *port binding* untuk *container* `paralife-ai` menggunakan `127.0.0.1:8380:8000`. Hal ini menyebabkan *port* tersebut hanya bisa diakses dari dalam *localhost* server itu sendiri, sehingga *container* `cloudflared` (yang berjalan di Docker network berbeda/bridge bawaan) tidak bisa menjangkaunya.
- **Solusi:** Mengubah *port binding* di `compose.yaml` menjadi `10.10.4.200:${HOST_PORT:-8380}:8000` agar terbuka untuk LAN internal server, sehingga `cloudflared` bisa berkomunikasi ke alamat host tersebut secara aman tanpa terekspos secara publik bila *firewall* tertutup.

## 2. Perbaikan Error Front-end (Ardnotes)
- **Masalah:** Halaman *Ardnotes* berhenti me-*render* (tampilan mandek / memuat terus menerus) dan *console* menampilkan error:
  `Uncaught (in promise) TypeError: Cannot set properties of null (setting 'innerHTML') at loadFiles`
- **Penyebab:** Pada fungsi `bindNoteEditor` di `app-20260623-r20.js`, sistem secara membabi-buta mencoba menambahkan *event listener* (`onsubmit`, `onclick`, `onpaste`) dan memanipulasi *DOM* (`innerHTML`) untuk komponen form seperti `#noteForm`, `#noteUploadForm`, `#noteContent`, dan `#noteAttachments`. Padahal, ketika mode yang sedang aktif adalah *preview* biasa (bukan mode *edit*), elemen-elemen form tersebut tidak dirender ke halaman, sehingga mengembalikan nilai `null`.
- **Solusi:** Membungkus seluruh inisialisasi *event* (seperti `onsubmit`, `onclick`, `onpaste`) ke dalam blok pemeriksaan kondisional `if (elemen)` sehingga *listener* hanya diikat jika elemennya memang ada di dalam DOM.

## 3. Penanganan Syntax Error (Duplikasi & Kurung Kurawal)
- **Masalah:** Setelah perlindungan *null* ditambahkan, terjadi `SyntaxError: Identifier 'renderBackup' has already been declared` dan `SyntaxError: Unexpected end of input`.
- **Penyebab:** 
  - Terdapat tanda kurung tutup `}` yang tertinggal saat membungkus pengecekan form. Hal ini menyebabkan kode di bagian bawah (termasuk fungsi-fungsi lain) terperangkap dalam *scope* fungsi yang belum ditutup.
  - Ternyata fungsi `renderBackup()` memang dideklarasikan dua kali (duplikat persis) di file JS lama. Ketika *bracket* tidak seimbang, perambatan *scope* membuat *browser* (mode ketat) melemparkan *SyntaxError* untuk deklarasi ganda ini.
- **Solusi:**
  - Melengkapi dan menyeimbangkan jumlah tanda kurung buka dan tutup di dalam `app-20260623-r20.js`.
  - Menghapus fungsi `renderBackup()` ganda yang tersisa (yang menjadi sumber konflik deklarasi di *level* blok).

## 4. Invalidasi Cache (Cache-Busting)
- **Masalah:** Meskipun perbaikan sudah diunggah, pengguna dan Cloudflare masih memuat JavaScript versi lama yang salah, menyebabkan error terus muncul kecuali jika pengguna secara sadar melakukan *Hard Refresh*.
- **Penyebab:** *Browser* dan *Edge network* melakukan mekanisme *caching* agresif untuk file aset statis `.js`.
- **Solusi:** Mengubah string versi atau parameter URL (dari `?v=dark35` secara bertahap hingga menjadi `?v=dark38`) di atribut `src` untuk file JS dan CSS di dalam `dashboard.html`. Hal ini secara paksa (*force*) membuat semua *browser* dan CDN mengunduh file versi mutakhir segera setelah mereka memuat ulang `dashboard.html`.

## 5. Deployment
- **Tindakan:** Memindahsalinkan file `app-20260623-r20.js` dan `dashboard.html` ke *production server* via SCP, lalu menyalinnya langsung ke dalam *volume / mount container* yang berjalan.
- **Tindakan Lanjutan:** Melakukan `docker compose restart paralife-ai` guna memastikan server aplikasi memuat *template* HTML terbaru dari penyimpanan lokalnya.

## 6. Penanganan Bug AI Plan JSON Nested Object
- **Masalah:** Saat menjalankan AI Plan Day, modal membuang seluruh proposal task dengan pesan "4 action AI dibuang karena tidak valid atau kurang konteks", dan menghasilkan JSON action kosong (`"action": null`).
- **Penyebab:** DeepSeek secara otomatis membungkus parameter aksi ke dalam `{"data": {...}}` alih-alih meletakkannya di *root object*. Parser backend (`normalize_plan_action`) tidak dirancang untuk menggali nilai `title` atau `category_id` ke kedalaman *nested object* tersebut, sehingga menganggap aksinya tidak memiliki parameter valid dan membuangnya.
- **Solusi:** 
  1. Menegaskan sistem prompt dengan instruksi "PENTING: Objek dalam array actions harus berupa flat JSON dengan key 'action'. Jangan gunakan nested object 'data'."
  2. Memoles `normalize_plan_action` dengan fungsi `flattening` otomatis: jika terdeteksi properti `data` (sebagai dictionary) dan properti `type`, maka backend akan menarik isinya ke tingkat teratas agar terbaca dengan benar.
