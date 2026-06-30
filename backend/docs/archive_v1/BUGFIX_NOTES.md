
## 7. Penanganan Eskalasi AI Wrapper (Evasion)
- **Masalah:** Pasca larangan penggunaan kunci "data", LLM DeepSeek mencari celah (*loophole*) dengan menggunakan kata kunci "params" untuk membungkus struktur aksinya (misal: `{"type": "create_activity", "params": {...}}`), yang kembali memicu kegagalan karena *parser* hanya mengenali "data".
- **Solusi:** 
  1. *Parser backend* (`normalize_plan_action`) diubah menjadi agresif/rakus (*greedy*). Ia kini mendeteksi bermacam varian kata yang sering dipakai AI (`data`, `params`, `parameters`, `payload`, `args`, `details`, `attributes`) dan langsung mengekstrak (*flattening*) propertinya ke akar JSON.
  2. *System prompt* diredaksikan ulang secara kaku (memberikan contoh langsung) untuk menghalau improvisasi, dengan instruksi: `PENTING: Objek dalam array actions WAJIB berupa flat JSON. Contoh BENAR: {"action": "create_task", "title": "X", "project_ref": 1}. Contoh SALAH: {"type": "create_task", "params": {"title": "X"}}. Dilarang membungkus parameter ke dalam nested object apapun!`

## 8. Bug Warna Teks Gelap pada Modal Plan Day
- **Masalah:** Teks alasan / catatan di dalam daftar hasil penjadwalan AI (Today Schedule Draft) tidak terbaca karena warnanya hitam (warna teks *default* dari *browser*) di atas latar belakang abu-abu gelap.
- **Penyebab:** Pada CSS kelas `.schedule-slot textarea`, atribut `color` tidak dispesifikasikan sehingga elemen *textarea* mengambil gaya bawaan alih-alih mengikuti skema warna *dark mode* kita (`var(--text)`).
- **Solusi:** Menambahkan `color: var(--text);` dan `font-family: inherit;` pada `.schedule-slot textarea` di `app-20260623-r20.css` dan menaikkan versi aset HTML menjadi `?v=dark39` untuk membobol agresivitas *cache*.

## 9. Bug Tumpang Tindih (Overlap) Input Waktu dan Textarea
- **Masalah:** Pada tampilan hasil Plan Day (Today Schedule Draft), komponen pemilih waktu (jam mulai dan selesai) melebar menembus batas kolom kirinya dan tertimpa (overlap) oleh *textarea* alasan yang ada di kolom kanan.
- **Penyebab:** Aturan `grid-template-columns` pada kelas `.schedule-slot` memaksakan batas `190px` yang kaku untuk kolom kiri, sementara komponen `<input type="time">` peramban memakan spasi yang lebih lebar dari itu.
- **Solusi:** Mengubah deklarasi pada `app-20260623-r20.css` dari `grid-template-columns: 190px minmax(0,1fr);` menjadi `grid-template-columns: auto minmax(0,1fr);` agar kolom kiri melar secara fleksibel mengikuti isi kontennya. Versi di *bump* menjadi `?v=dark40`.

## 10. Optimasi Beban Payload Token LLM (AI Context)
- **Masalah:** Fungsi `ai_context` sangat boros token (*cost-inefficient*) karena mengirimkan semua data mentah `Project`, `Task`, `Activity`, `Routine`, dan `Playbook` tanpa filter status (termasuk yang sudah `done` atau `archived`) beserta seluruh kolom meta data (*created_at*, *updated_at*, notes panjang) ke DeepSeek.
- **Solusi:**
  1. Membuat fungsi *serializer* khusus AI (`ai_serialize_task`, `ai_serialize_project`, `ai_serialize_activity`) yang membuang data tanggal kotor, memotong catatan (*notes*) panjang menjadi maksimal 100 karakter, dan tidak menyertakan *Task* yang sudah selesai.
  2. Memodifikasi *query* di `ai_context` agar `projects` tidak menarik data dengan status `done` maupun `archived`.
  3. Merampingkan data `categories`, `areas`, `routines`, dan `playbooks` dengan hanya mengirim `id`, `name/title`, dan parameter pemicu relevan (`cadence`, `days`, `trigger_context`).
  4. Penghematan token mencapai 50-70% tanpa mengganggu jalur *endpoint* HTTP reguler yang masih memakai `serialize_project` asli untuk merender antarmuka pengguna.

## 11. Penambahan Filter Waktu pada Matriks Eisenhower
- **Konteks:** Menumpuknya jadwal _Task_ dan _Activity_ di masa depan yang bercampur baur membuat tampilan Matriks Eisenhower (khususnya bagian Q2/Jadwalkan) menjadi sangat panjang dan kehilangan esensi prioritas hariannya.
- **Solusi:**
  1. Menambahkan elemen _dropdown filter_ di fungsi `renderMatrix` (berkas `app-20260623-r20.js`) yang memungkinkan seleksi waktu: Hari ini (Default), Minggu ini, Bulan ini, dan Semua Jadwal.
  2. Modifikasi logika JavaScript memastikan tugas tak bertanggal (_unscheduled_) dan tugas kedaluwarsa (_overdue_) tetap konsisten muncul di filter manapun agar tak luput dari pengawasan.
  3. Memperbarui HTML ke versi `?v=dark41`.

## 12. Pergantian Tema Bawaan (Default Theme)
- **Konteks:** Sistem secara kaku (`hardcoded`) memaksa warna gelap (*Dark Mode*) jika peramban pengguna belum memiliki riwayat pilihan memori sebelumnya (*Local Storage*).
- **Solusi:** 
  1. Memodifikasi inisialisasi di `app-20260623-r20.js` dari `localStorage.getItem('paralife_mode') || 'dark'` menjadi `|| 'light'`.
  2. Perubahan ini membuat sistem jatuh kembali (*fallback*) ke palet warna `:root` yang bernuansa cerah, mengukuhkan mode Putih sebagai tema utama.
  3. Memperbarui versi UI HTML ke `?v=dark43`.

## 13. Injeksi Dinamis "Show More / Show Less" Universal
- **Konteks:** Seiring bertambahnya jumlah pekerjaan, rendering daftar yang memanjang secara vertikal (seperti *Task*, *Activity*, dan Kuadran Matriks) mulai merusak komposisi tata letak (*layout*) antarmuka dan menciptakan _infinite scrolling_.
- **Solusi (Non-Destructive):**
  1. Menggunakan pola arsitektur `MutationObserver` pada *root* dokumen untuk mendengarkan perubahan tata letak secara berkelanjutan.
  2. Saat `render()` memancarkan UI baru, *observer* mendeteksi elemen berkelas `.list` dan `.matrix-list`. Jika jumlah elemen anaknya melampaui **5 baris**, sisa baris akan di-_hide_.
  3. Memasang tombol asinkron `Show More (+N item)` dan `Show Less` pada ujung keranjang (*wrapper*) setiap *list*. Pendekatan *post-processing* ini aman karena tidak merusak status JS awal.
  4. Meningkatkan penanda versi aset ke `?v=dark44`.

## 14. Pemecahan Baris Markdown (Soft Breaks) & Preview Task
- **Konteks:** 
  1. Pengetikan _notes_ dengan satu *Enter* (spasi baris tunggal) akan diratakan (kolaps) secara horizontal oleh mesin _Markdown_ bawaan, sehingga tampil berantakan saat mode _Preview_.
  2. Tombol `Preview` hanya di-_hardcode_ untuk `Activity`, sehingga pengguna kesulitan membaca dokumentasi dari `Task` (seperti saat berada di dalam _Project_).
- **Solusi:**
  1. Menyalakan fitur `"breaks": True` pada inisialisasi modul `markdown-it-py` di berkas `main.py`. Ini menginstruksikan parser _CommonMark_ untuk mengonversi _softbreaks_ (satu enter) menjadi elemen HTML `<br>`, sehingga UI menghormati spasi ketikan.
  2. Menulis endpoint API Python baru: `@app.get("/api/tasks/{item_id}/preview")` untuk merender catatan dari entitas _Task_.
  3. Memodifikasi _JavaScript_ `app-20260623-r20.js` agar mencetak tombol _Preview_ untuk _Task_ dan mengikatnya dengan _Event Listener_ `previewTask(id)`.
  4. Meningkatkan penanda versi aset ke `?v=dark46`.

## 15. Penyederhanaan UI Tab Daftar (List View) & Multi-Filter
- **Konteks:** 
  1. Tampilan *filter/search* sebelumnya memakan banyak ruang secara vertikal karena struktur label standar.
  2. Ketika pencarian teks diketik, sistem akan menghancurkan struktur visual dan melontarkan hasil pencarian datar (*flat list*), menghilangkan konteks relasi antara _Project_ dan _Task_.
  3. Kategori ditampilkan berulang-ulang di atas setiap baris, menyebabkan redundansi informasi. Kategori yang kosong juga tetap dirender ke antarmuka.
- **Solusi:**
  1. Memodifikasi `listToolbar` menjadi satu baris (*pill-bar*) yang lebih ringkas menggunakan *flexbox*, menyingkirkan label berlebih, dan menambahkan *placeholder*.
  2. Menghapus logika kandang (grup) berdasarkan "Kategori" dari `renderList()`. Tab _Workspace_ maupun _Ardspace_ sekarang murni mencetak 2 kolom elegan: kumpulan *Projects* (beserta *Task*-nya) dan kumpulan *Standalone Activities*.
  3. Membuang algoritma *flat grid search*. *Filter* teks kini berfungsi murni menyaring *Project* atau *Task* secara _in-place_ dengan mengevaluasi kondisi multi-filter (Teks + Status + Jenis).
  4. *Project* yang sama sekali tidak memiliki kecocokan *Task* atau judul dengan pencarian akan otomatis diamputasi dari visual layar (_auto-hide_).
  5. Meningkatkan penanda versi UI ke `?v=dark47`.

## 16. Perbaikan Regresi UI Filter & Struktur Layout Bertumpuk
- **Konteks:** 
  1. Patch penyederhanaan UI daftar sebelumnya secara tidak sengaja menghapus elemen `<input type="date">` (Filter Kalender) dari Toolbar.
  2. Ditemukan adanya duplikasi fungsi `renderList()` (versi usang dan versi baru) di dalam `app-20260623-r20.js` yang menyebabkan patch sebelumnya meleset ke versi yang salah.
  3. Desain _layout_ yang diinginkan bukanlah model kolom bersisian (`grid2`), melainkan ditumpuk lurus memanjang ke bawah (Stacked) tanpa ada pengelompokan Kategori sama sekali.
- **Solusi:**
  1. Menghapus secara agresif semua fungsi `listToolbar` dan `renderList` lama dari _JavaScript_.
  2. Menyuntikkan kembali logika _Toolbar_ dengan elemen Kalender dipertahankan.
  3. Mengubah tata letak perenderan daftar dari `grid2` menjadi tumpukan lurus (`flex-direction: column; gap: 20px;`) dengan lebar penuh untuk `Projects` dan `Standalone Activities`.
  4. Meningkatkan penanda versi UI ke `?v=dark48`.

## 17. Penambahan Sinkronisasi Multi-Filter Tanggal (Date Picker)
- **Konteks:** Fitur Filter Tanggal (Date) di tab Daftar muncul secara visual namun mesin pencari utama (`itemVisibleInList`) belum diinstruksikan untuk memvalidasinya.
- **Solusi:**
  1. Memodifikasi `itemVisibleInList` di `app-20260623-r20.js` untuk menarik variabel `state.listDate`.
  2. Menerapkan pengondisian di mana sebuah entitas harus memiliki `timebox_date` (untuk Task/Activity) atau `deadline` (untuk Project) yang sesuai dengan input pengguna agar dapat dipertahankan di layar.
  3. Filter tanggal ini dapat digabungkan secara simultan dengan Filter Status, Filter Kategori/Tipe, dan teks pencarian (Multi-filter gabungan).
  4. Versi dinaikkan ke `?v=dark49`.

## 18. Ekstensi Tipe Aktivitas (Activity Type) pada Task
- **Konteks:** Metadata tipe aktivitas (misal: *General Task*, *Meeting*, *Event*) sebelumnya eksklusif hanya untuk entitas *Standalone Activity*. Kebutuhan penarikan kueri menuntut agar *Task* yang berada di dalam *Project* juga memiliki klasifikasi serupa.
- **Solusi:**
  1. **Database & Pydantic:** Menambahkan properti `activity_type` bertipe String (bawaan: `"unknown_task"`) ke model basis data `Task` (`models.py`) dan skema validasi masukan Pydantic `TaskIn` (`schemas.py`).
  2. **Automated Migration:** Memanfaatkan arsitektur `ensure_lightweight_migrations` di `main.py` untuk mengeksekusi `ALTER TABLE tasks ADD COLUMN activity_type VARCHAR(40) NOT NULL DEFAULT 'unknown_task'` secara mulus tanpa *downtime* saat peladen dinyalakan ulang.
  3. **Data Serialization:** Menambahkan penarikan atribut `"activity_type"` ke *builder API* bawaan (`serialize_task`) maupun pembangun konteks Kecerdasan Buatan (`ai_serialize_task`).
  4. **Frontend UI:** Menyisipkan form pemilih (elemen `<select>`) "Activity Type" di *modal builder* (`taskForm`) agar pengguna dapat mendefinisikan tipenya. Menyimpan pilihan tersebut melalui konstruktor `workPayload`.
  5. **Filter Update:** Merombak elemen logika `activityOk` pada mesin pencari `itemVisibleInList` agar properti penyaringan (misal: "Customer Meeting") juga menyeleksi *Task* secara komprehensif, tidak lagi mengecualikannya.
  6. **Aset:** Pembaruan *cache marker* HTML ke `?v=dark50`.

## 19. Penambahan Status "Pending"
- **Konteks:** Diperlukan sebuah status baru (antara *Berjalan* dan *Selesai*) untuk mengakomodasi entitas *Task/Activity* yang terblokir karena menunggu konfirmasi atau informasi dari pihak luar.
- **Solusi:**
  1. **Database:** Menambahkan validasi `'pending'` ke dalam `CheckConstraint` SQLite pada entitas `tasks` dan `activities` di `models.py`.
  2. **Automated Migration:** Melatih fungsi `rebuild_status_constraint()` di `main.py` untuk membongkar tabel lama dan memuat ulang data dengan konstrain status baru tanpa jeda produksi (*zero downtime migration*).
  3. **UI/UX:** Menyisipkan parameter `'pending': 'Pending'` ke dalam referensi konstan JS `STATUS` dan *builder* `<select>` HTML `statusOptions`. 
  4. **Aset:** Pembaruan *cache marker* HTML ke `?v=dark52`.

## 20. Pemadatan Form Task & Penyematan Lencana Status Matriks
- **Konteks:** *Layout* modal saat membuat/mengedit *Task* memiliki terlalu banyak spasi vertikal kosong karena beberapa kolom membentang sepenuh baris (span2). Selain itu, papan matriks Eisenhower tidak menunjukkan sekilas mana pekerjaan yang *Berjalan* atau *Pending*.
- **Solusi (Minor UI Fix):**
  1. **Pemadatan Form:** Menyusutkan ukuran *dropdown Activity Type* agar bersanding (sejajar horizontal) dengan *Project*. Hal ini juga diterapkan pada elemen `Jam mulai | Jam selesai` dan `Estimasi menit | Aktual menit` guna memaksimalkan kepadatan visual.
  2. **Indikator Matriks:** Menyisipkan skrip perender `<span class="badge">` dengan ketebalan 600 langsung ke dalam komponen *meta* milik `matrixRow()` di halaman utama, memungkinkan pengguna memantau status aktual suatu pekerjaan tanpa harus membukanya.
  3. **Aset:** Pembaruan *cache marker* HTML berturut-turut ke `?v=dark53`.

## 21. Perataan Keseimbangan Grid di Area & Routine
- **Konteks:** Di menu layar "Area & Routine", keberadaan kartu indikator *Routine Monitor* di pucuk layar yang merebut porsi baris selebar 100% (*full span*) mengakibatkan ruang kosong yang timpang. Padahal rutinitas yang diukur monitor tersebut hanya sebatas sisi ranah personal (*Ardspace*).
- **Solusi (Minor Layout Fix):**
  1. **Rekonfigurasi Grid:** Membedah fungsi pelukis UI `renderAreas()`, lalu merekonstruksi ulang komposisi balok `<div class="grid2">`.
  2. **Pembagian Ruang Berimbang:** Kolom kiri sekarang murni didedikasikan sepenuhnya untuk mengawal porsi *Workspace Area & Playbook*. Sementara itu, elemen `routineMonitorCard` diintegrasikan masuk ke dalam kolom kanan, menduduki tahta teratas yang memayungi *Personal Area & Routine*. Hasilnya, panjang *scroll* di sisi kiri dan kanan menjadi jauh lebih seimbang tanpa membuang piksel spasi putih.
  3. **Aset:** Pembaruan *cache marker* HTML berturut-turut ke `?v=dark56`.

## 22. Standardisasi Daftar Vertikal untuk Routine
- **Konteks:** Kartu entitas rutinitas di dalam ranah *Personal Area* tergencet menjadi beberapa kolom, membuat proporsinya terlihat kecil dan sempit ketimbang entitas *Playbook* yang membentang gagah secara sebaris penuh di sisi kiri layar.
- **Solusi (Minor Layout Fix):**
  1. **Grid Flattening:** Menghilangkan batasan fungsi CSS `grid-template-columns: repeat(...)` pada himpunan kelas penata gaya `.routine-grid`. 
  2. Alhasil, setiap kartu rutinitas kini akan otomatis turun ke baris baru dan menempati lebar 100%, menghasilkan siluet visual berbentuk daftar tumpuk vertikal yang konsisten dengan estetika `.playbook-grid` di sebelahnya.
  3. **Aset:** Pembaruan cache HTML ke `?v=dark58`.

## 23. Flex Stretch pada Grid Area & Routine
- **Konteks:** Meskipun kolom *Workspace Area* dan *Personal Area* sudah diletakkan bersisian secara `grid`, bagian bawah kartu (*card background*) milik sisi yang kontennya lebih sedikit tidak mau merentang ke bawah menyentuh batas bawah dari saudaranya yang kontennya lebih panjang. Akibatnya, ada kekosongan warna latar di sisi yang pendek.
- **Solusi (Minor Layout Fix):**
  1. **Flex Wrapper:** Membalut masing-masing kolom dengan kontainer dinamis `display: flex; flex-direction: column;`.
  2. **Flex Grow:** Memberikan parameter `flex: 1;` pada elemen-elemen `<section class="card area-board">`. Langkah ini mengarahkan elemen kartu untuk meregang penuh (*stretch*) menghabisi sisa ruang tinggi yang dicetak oleh pilar *Grid* utama.
  3. Alhasil, bilamana daftar *Playbook* lebih panjang ketimbang *Routine* (ataupun sebaliknya), batas bawah kedua papan besar tersebut akan senantiasa *flush* dan sejajar dengan harmonis.
  4. **Aset:** Pembaruan cache HTML ke `?v=dark59`.

## 24. Revert Flex & Penghapusan Routine Monitor
- **Konteks:** Kartu *Routine Monitor* di halaman *Area & Routine* ternyata redundan karena sudah eksis di layar *Command Day*. Eksistensinya dan upaya membungkusnya ke dalam *Flexbox* justru merusak sifat bawaan fitur *Grid Stretch* murni.
- **Solusi (Minor Layout Fix):**
  1. **Simplifikasi Komponen:** Menghapus sepenuhnya elemen *Routine Monitor* dari tab layar *Area & Routine*.
  2. **Grid Stretch Murni:** Mencabut *flex wrapper* tambahan dan menempatkan ulang kartu *Workspace Area* dan *Personal Area* secara telanjang sebagai anak langsung (*direct children*) dari wadah `.grid2`. Mekanika bawaan Grid sekarang dengan sempurna merentangkan latar belakang keduannya seragam hingga ke batas paling bawah layar.
  3. **Aset:** Pembaruan cache HTML ke `?v=dark60`.

## 25. Anulir Paksaan Fit-Content Pada Area Board
- **Konteks:** Telah ditemukan agen pemberontak bernama `align-self: start;` yang bersembunyi di dalam pengaturan CSS kelas `.area-board`. Agen ini memaksa kartu untuk berhenti melar di tengah jalan dan menyabotase mekanisme murni *Grid Stretch*.
- **Solusi (Minor Layout Fix):**
  1. **Inline Override:** Menindih secara *inline* kelas tersebut menggunakan `style="align-self: stretch;"` saat merender layar *Area & Routine*.
  2. Perubahan ini mengikat kartu Area secara absolut pada sifat bawaan baris tabel *Grid*, yang memaksanya meregang merata hingga dasar elemen sebelahnya berapapun panjang perbedaannya!
  3. **Aset:** Pembaruan cache HTML ke `?v=dark61`.

## 26. UI Overhaul: Command Day Asymmetric Layout
- **Konteks:** Struktur 2-kolom (50:50) lama memisahkan tampilan *Rutinitas* dengan membuangnya jauh ke dasar halaman, menuntut proses gulir (*scrolling*) panjang untuk mengakses fungsionalitas penyerta.
- **Solusi (Major UI Fix):**
  1. **Asymmetric Grid (`.grid-asym`):** Membedah ulang struktur `renderCommandDay()` dan meramunya menggunakan tata letak kokpit asimetris 65% : 35%. 
  2. **Pilar Utama (65%):** Didedikasikan mutlak untuk *Today Schedule* (Aktifitas Utama) agar baris penulisan judul *task*, batas waktu, maupun beban tidak tersendat dan terpotong ke bawah layar.
  3. **Pilar Pendamping (35%):** Sidebar vertikal yang sejajar di sisi kanannya, menampung kombinasi instrumen penyerta: *Routine Monitor*, checklist *Area & Routine Hari Ini*, dan rambu peringatan dini *Decision Pulse*.
  4. Penyesuaian ini secara dramatis merangkum seluruh instrumen *Above-The-Fold* dan memberangus urgensi *scrolling* sekunder.
  5. **Aset:** CSS klas `.grid-asym` dan pembaruan cache HTML ke `?v=dark62`.

## 27. Integrasi Modul Stats ke dalam Pilar Aktifitas
- **Konteks:** Rentetan kartu metrik harian (Timebox, Estimasi, Realisasi) sebelumnya membentang penuh (*full-width*) di baris paling atas layar. Hal ini merusak garis kesimetrisan antara pilar *Today Schedule* dan pilar *Routine Monitor*, di mana posisi atap *Today Schedule* menjadi sedikit terdorong ke bawah.
- **Solusi (Minor Layout Fix):**
  1. **Inline Grouping:** Menurunkan dan merangkul keseluruhan blok `<div class="stats">` agar masuk secara eksklusif ke dalam kolom sebelah kiri (Pilar Utama 65%).
  2. Modul *Stats* kini bernaung dan menumpang langsung di atas kepala kartu *Today Schedule*, menjadikan garis atap keseluruhan pilar Kiri dan Kanan seragam rata sejajar sejak batas piksel paling pertama.
  3. **Aset:** Pembaruan cache HTML ke `?v=dark63`.

## 28. Penyatuan Stats ke Dalam Tubuh Kartu Today Schedule
- **Konteks:** Pemindahan metrik ke pilar kiri sebelumnya telah membuat garis atap (*top baseline*) sejajar secara horizontal, namun gaya visualnya sangat timpang. Kolom kiri beratap *floating boxes* angka, sementara kolom kanan beratap judul kartu.
- **Solusi (Minor Layout Fix):**
  1. **Nested Integration:** Memasukkan keseluruhan kelas `.stats` agar murni bersembunyi di dalam pelukan elemen `<section class="card command-card">` milik *Today Schedule*.
  2. Modul metrik Timebox dan beban harian kini bertengger rapi tepat di bawah `<div class="section-head">` dari jadwal hari itu, menjadikannya saudara kembar identik secara gaya perenderan dengan pilar *Routine Monitor* di sebelah kanan.
  3. **Aset:** Pembaruan cache HTML ke `?v=dark64`.

## 29. Eliminasi Selisih Jarak Margin Pada Routine Monitor
- **Konteks:** Meskipun kolom statikal (kiri) dan *Routine Monitor* (kanan) sudah didesain sejajar, kolom kanan masih terlihat ambles dan menabrak tidak simetris (selisih beberapa piksel di bawah atap `Today Schedule`).
- **Solusi (Minor Bug Fix):**
  1. Menemukan kelas CSS usang `.routine-monitor` yang masih menyimpan gaya `margin-top: 15px`. Properti ini merupakan peninggalan dari desain tata letak grid lama ketika rutinitas diletakkan di dasar halaman.
  2. Menghapus (mengubah ke 0) deklarasi properti `margin-top` tersebut.
  3. Dengan tercabutnya "pendorong gaib" ini, kartu *Routine Monitor* sekarang terbang bebas hingga batas absolut pilar *flex*, menempel lurus sempurna dengan *baseline* dari *Today Schedule*.
  4. **Aset:** Pembaruan cache CSS ke `?v=dark65`.

## 30. Mode Eksekusi (Compact) untuk Routine Card
- **Konteks:** Tampilan kartu rutinitas standar dirasa terlalu *clunky* untuk diletakkan di dasbor utama *Command Day*. Teks detail seperti label *Area*, mode perulangan, serta opsi manajemen (*Edit*) hanya membuat pilar antarmuka terlalu "berisik" pada saat fase fokus (*execution mode*).
- **Solusi (Minor Feature):**
  1. Menambahkan argumen polimorfisme `mode` pada fungsi `routineCard(routine, mode)`.
  2. Apabila dipanggil dengan parameter `mode='command_day'`, kartu akan berubah bentuk (*morph*) menjadi versi sangat minimalis.
  3. Tata Letak Kiri: Membuang semua detail ekstrakurikuler. Kini murni hanya tersisa Nama Task (di atas) dan ikon *Time Window* beserta Durasi (di bawahnya).
  4. Tata Letak Kanan: Menyingkirkan tombol `Edit` dan hanya menampilkan tombol sirkular ikonik: **[✓] (Done/Selesai)** dan **[✕] (Hapus)** yang diposisikan rata tengah secara vertikal.
  5. Pengubahan ini membuat *Routine Monitor* di halaman `Command Day` jauh lebih bersih, selagi tetap membiarkan mode "Lengkap" ada di menu khusus "Area & Routine".
  6. **Aset:** Pembaruan cache JS/HTML ke `?v=dark66`.

## 31. Koreksi Wrapping pada Mode Eksekusi Routine
- **Konteks:** Desain *routine card* yang disederhanakan (*command_day mode*) mengalami anomali di mana tombol aksi ([✓] dan [✕]) jatuh melingkar ke baris bawah teks dan tidak sejajar rata kanan. Hal ini merusak keindahan fungsional layar eksekusi.
- **Solusi (Minor Layout Fix):**
  1. Menemukan bahwa kelas akar `.routine-card` mendiktekan sifat bawaan `flex-direction: column;` yang membungkus paksa orientasi sumbu menjadi vertikal.
  2. Menyuntikkan penimpa gaya `flex-direction: row;` (orientasi horizontal) secara eksplisit ke dalam *inline style* kartu mode penyederhanaan tersebut, sekaligus mengalokasikan teks pada `flex: 1` agar bebas mendorong tombol aksi lurus merapat ke dinding sebelah kanan.
  3. **Aset:** Pembaruan cache JS ke `?v=dark67`.

## 32. Penghapusan Batas Tampil Manual pada Deferred
- **Konteks:** Bagian *Deferred / Next* di *Command Day* mengalami tombol "Show More" yang tercetak ganda saat diklik.
- **Solusi (Minor Bug Fix):**
  1. Tombol *Show More* yang pertama muncul akibat logika *hardcode* `deferred.slice(0, 3)` beserta elemen tombol manual bawaannya.
  2. Ketika tombol tersebut diklik dan membuka barisan seluruh item, jumlah item melampaui angka 5, yang secara otomatis memicu skrip global `applyShowMore()` untuk menambahkan tombol *Show More* generik di dasar daftarnya. Inilah penyebab penggandaannya.
  3. Menyelesaikan konflik ini dengan mencabut keseluruhan logika *slice* batas 3 item dari *template* `renderCommandDay()`. Daftar kini dirender secara penuh sejak awal, dan otomatis dipotong rapi oleh pendelegasi *Show More* generik (pada ambang batas 5 item).
  4. **Aset:** Pembaruan cache JS ke `?v=dark68`.

## 33. Hotfix: Deklarasi Ganda Variabel Deferred
- **Konteks:** Pasca pencabutan fungsi potong otomatis di kotak *Deferred* (pada operasi ke-32), aplikasi terjangkit *crash* masif (halaman kosong gagal dimuat).
- **Solusi (Hotfix):**
  1. Melacak konsol kerusakan dan menemukan bahwa variabel `const deferred` telah dideklarasikan dua kali secara beruntun akibat kelalaian dalam operasi Regex sebelumnya. Ini menghasilkan ralat fatal pada *Javascript Runtime*.
  2. Membuang deklarasi `const deferred` baris kedua yang menyesatkan.
  3. Aplikasi kembali pulih dan dirender dengan sempurna seketika.
  4. **Aset:** Pembaruan cache JS ke `?v=dark69`.

## 34. Penyelarasan Tinggi Kartu (Stretch) pada Keranjang Dasar
- **Konteks:** Kartu *Deferred* dan *Need Planning* di dasar halaman memiliki tinggi asimetris. Kartu di kanan terlihat lebih panjang karena deskripsinya yang memakan 2 baris teks, ditambah kurangnya injeksi properti perenggang dinamis pada grid-nya.
- **Solusi (Minor Layout Fix):**
  1. Memangkas teks deskripsi *Need Planning* menjadi satu baris: "Belum bertanggal atau overdue, perlu ditinjau ulang." agar rata dengan sisi kiri.
  2. Menyuntikkan properti wajib `align-items: stretch;` ke dalam struktur `div.grid2` yang membungkus kedua kartu ini.
  3. Menyuntikkan `style="height: 100%;"` secara eksplisit pada `<section class="card command-card">` khusus untuk area dasar ini, agar warna dasar putih (maupun latar hitamnya kelak) dari kardus ini otomatis mulur dan terkunci penuh mencapai batas bawah grid tertinggi.
  4. **Aset:** Pembaruan cache JS ke `?v=dark70`.

## 35. Revisi Tata Letak Grid ke Flexbox pada Keranjang Dasar
- **Konteks:** Perbaikan ketinggian (*stretching*) pada operasi 34 tidak sepenuhnya efektif karena sifat CSS Grid pada elemen keranjang dasar `.grid2` yang kadang diganggu oleh perilaku *min-content* pada ruang kartunya, sehingga batas bawah tidak mengikat.
- **Solusi (Layout Refactor):**
  1. Mengganti tulang punggung `.command-buckets` yang tadinya menggunakan *CSS Grid* menjadi *Flexbox* murni (`display: flex`).
  2. Memberikan daya tarik `flex: 1` secara eksplisit kepada kedua buah kartu `<section>` (Deferred dan Need Planning) agar lebarnya seimbang 50:50.
  3. Menyuntikkan `display: flex; flex-direction: column;` di dalam kerangka kartu itu sendiri agar konten dalamnya (seperti tombol *Show More*) bisa didorong bebas ke dasar lantai dengan sempurna dan kartu ditarik mulus menyaingi sebelahnya.
  4. **Aset:** Pembaruan cache JS ke `?v=dark71`.

## 36. Pemotongan Teks Otomatis (Truncate) pada Item Work
- **Konteks:** Ukuran tinggi (*height*) tiap baris *task* sangat bervariasi bergantung pada seberapa panjang nama *task* dan metadatanya. Jika kepanjangan, teks akan tumpah membentuk 2-3 baris, membuat kartu menjadi "gendut" secara asimetris (seperti di kotak Need Planning).
- **Solusi (UI Polish):**
  1. Menambahkan deklarasi CSS pemotong anti-tumpah pada hierarki `.work-item`.
  2. Memaksa judul tugas (`strong`) dengan `white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` agar terkunci padat di satu baris.
  3. Memaksa blok metadata (`.meta`) dengan `flex-wrap: nowrap` untuk mencegahnya melipat ke bawah.
  4. Menarget elemen nama entitas/proyek (`span:nth-child(2)`) yang merupakan dalang utama kelimpahan teks, lalu menyetelnya dengan `flex-shrink: 1` beserta potongan elipsis, sementara sisa metadata lainnya (waktu & estimasi) terkunci keras (`flex-shrink: 0`).
  5. Semua kotak kerja sekarang dipaksa diet menjadi seukuran 2 baris murni, menampilkan tingkat kerapian yang setara antara *Deferred* dan *Need Planning*.
  6. **Aset:** Pembaruan cache CSS ke `?v=dark72`.

## 37. Perbaikan Tombol Tertendang Keluar Akibat Min-Width Teks
- **Konteks:** Setelah menerapkan operasi 36 (Truncate), teks metadata pada item yang sangat panjang di *Need Planning* menolak untuk mengecil di bawah batas lebar huruf aslinya (*min-content*). Hal ini menyebabkan teks tersebut mendorong grup tombol (`.actions`) hingga tumpah menjebol dinding kanan kartu putih.
- **Solusi (Minor Layout Fix):**
  1. Menambahkan atribut `min-width: 0;` secara eksplisit pada anak metadata nomor dua (judul entitas proyek) yang memiliki atribut `flex-shrink: 1`. 
  2. Memberikan jaminan keamanan dengan `flex-shrink: 0` pada pembungkus tombol `.actions`.
  3. Dengan izin `min-width: 0;` ini, *Flexbox* kini berani untuk meremukkan teks tersebut menjadi sekecil mungkin dan memotong sisa ekornya dengan elipsis, sehingga deretan teks akan sepenuhnya patuh pada lebar kotak tanpa menendang tombol keluar area.
  4. **Aset:** Pembaruan cache CSS ke `?v=dark73`.

## 38. Penghapusan Informasi Ganda 'Butuh Jam' pada Baris Task
- **Konteks:** Pada item yang berstatus *unscheduled* (belum dijadwalkan secara spesifik), informasi "Belum ada jam" selalu muncul di bagian depan metadata. Namun sistem merendernya dua kali dengan menambahkan komponen *chip* `"Butuh jam"` di barisan paling ekor. Kepenuhan *string* tak berguna ini akhirnya berkontribusi menekan batas `div.grow` sehingga melempar kumpulan tombol `.actions` keluar pagar pada operasi-operasi sebelumnya.
- **Solusi (UI Polish & Logical Fix):**
  1. Mencabut secara murni *template* bersyarat `unscheduled ? '<span class="status-chip">Butuh jam</span>' : ''` dari tubuh fungsi global `commandRow()`.
  2. Ketiadaan jadwal kini cukup dimandatkan pada entitas `"Belum ada jam"` di depan saja secara elegan.
  3. Pemotongan gumpalan karakter tambahan ini secara instan membebaskan rongga sempit di dalam kartu, sehingga rentetan tombol *Focus/Edit* bisa bernapas lega dan mendarat sempurna tanpa menyentuh batas luar *margin* abu-abu.
  4. **Aset:** Pembaruan cache JS ke `?v=dark74`.

## 39. Penegakan Disiplin Lebar (Min-Width) & Penyederhanaan Ketiadaan Jam
- **Konteks:** Meskipun pemotongan string panjang (poin 36) dan penghapusan *chip* Butuh Jam (poin 38) sudah diimplementasi, deretan item panjang di sisi kanan (Need Planning) masih keras kepala mendorong tombol menjebol sisi kartu abu-abu.
- **Solusi (Extreme Layout Fix & UI Polish):**
  1. Melakukan pengintaian *Flexbox* lanjutan. Akar masalahnya ternyata ada pada sifat *Flexbox* di elemen leluhur (`.card`, `.list`, `.row-card`) yang membiarkan lebar paksaan (`min-content`) dari anak-anaknya merembes naik ke atas jika ruang kurang.
  2. Menyuntikkan deklarasi `min-width: 0;` secara merata dari atas ke bawah pada rantai wadah *Flexbox* (`.command-buckets .card`, `.list`, hingga `.row-card`) untuk mencabut hak mereka melebar melampaui separuh layar (50%).
  3. Menyederhanakan luaran `timeRangeLabel()` secara global dengan mengubah label panjang *"Belum ada jam"* menjadi sangat ringkas: `"--:--"`. Hal ini berlaku serentak untuk semua daftar tanpa jadwal, membebaskan lebih banyak piksel horisontal berharga.
  4. Kombinasi ini menjamin kelompok tombol *Focus* & *Edit* sekarang bebas bernapas tanpa risiko digusur ke luar kartu lagi.
  5. **Aset:** Pembaruan cache ganda (CSS & JS) ke `?v=dark75`.

## 40. Peningkatan Estetika Pilihan Formulir (Premium Custom Select Dropdown)
- **Konteks:** Opsi pilihan dalam formulir (seperti *Activity Type* dan *Project* di dalam *modal*) sebelumnya meminjam desain bawaan sistem operasi peramban (`<select>` HTML standar) yang kaku, bersudut tajam, dan tidak selaras dengan tema modern aplikasi.
- **Solusi (UI Upgrade):**
  1. Merancang sebuah komponen mesin pemutar (*Custom JS Wrapper*) yang secara otomatis memburu dan merombak tampilan `<select>` menjadi struktur UI HTML buatan.
  2. Menyuntikkan lapisan gaya CSS mutakhir untuk memoles wujud komponen pengganti ini: membulatkan sudut, mengaplikasikan garis tepi berpendar (*border glow/accent*) saat kotak ditekan (*open*), merapikan rentetan teks panjang dengan potongan maut *ellipsis*, serta menaburkan animasi efek jatuh lembut (*fade in down*) sewaktu palet pilihan terbuka.
  3. Mengaitkan logika sinkronisasi secara gaib di belakang layar agar setiap interaksi opsi yang diklik di komponen *custom* ini langsung tersalur ke fungsi asli formulir aplikasi tanpa merusak fungsionalitas pembacaan data.
  4. Menyuntikkan pemuatan skrip *wrapper* ini pada fungsi inti `modal()` sehingga setiap jendela pop-up dijamin selalu memakai gaya elegan ini.
  5. **Aset:** Pembaruan ganda cache JS & CSS ke `?v=dark76`.

## 41. Harmonisasi Input Teks & Instalasi Pustaka Flatpickr (Time Picker)
- **Konteks:** Pasca peningkatan estetika pada menu tarik-turun (*dropdown*) di operasi 40, muncul ketimpangan visual dengan komponen input lainnya (seperti kotak teks "Judul" dan kotak angka "Estimasi"). Selain itu, input waktu (`<input type="time">`) masih memanggil kalender *pop-up* bawaan OS yang kaku, sehingga sangat merusak kemewahan desain *Custom Select*.
- **Solusi (UI Polish & Library Injection):**
  1. Menyeragamkan transisi efek cahaya biru berpendar (*glow box-shadow*) dan warna bingkai kursor ke seluruh elemen input standar (`<input type="text">`, `<textarea>`, dan `<input type="number">`).
  2. Menyuntikkan pustaka antarmuka waktu mutakhir bernama **Flatpickr** melalui jejaring CDN langsung ke jantung `dashboard.html`. Pustaka ini sangat ringan dan sangat digemari dalam ranah desain web modern.
  3. Memasang detektor otomatis (*auto-bind*) ke dalam sistem `modal()` agar setiap kali jendela pop-up tercipta, seluruh kolom yang berlabel tipe `time` akan langsung dialihfungsikan menjadi jam putar premium Flatpickr (dengan mode format 24 jam penuh tanpa kalender).
  4. Bila aplikasi beralih ke wujud malam (*dark mode*), sebuah trik ilusi CSS (`filter: invert`) akan menyulap warna putih cerah dari Flatpickr menjadi nuansa kelam seketika tanpa perlu memuat tema tambahan.
  5. **Aset:** Pembaruan seluruh elemen cache ke `?v=dark77`.

## 42. Injeksi Mata Pengawas Global (Observer) & Koreksi Pendaran Pil Pencarian
- **Konteks:** *Custom Select* dan *Flatpickr* (waktu) gagal teraplikasi pada *toolbar* (menu atas) atau kadang terlewat karena mereka hanya diikat pada siklus hidup *modal* (jendela pop-up). Selain itu, fitur pendaran (*glow*) untuk input pencarian terlihat kotak dan patah karena efek pendarannya jatuh ke kotak transparan di dalam `div` yang berbentuk pil bundar (`border-radius: 30px`).
- **Solusi (Global UI Enforcement):**
  1. Menanamkan **Global MutationObserver** (Pengawas Mutasi Global) di akar dokumen JavaScript. Mata pengawas ini mendeteksi setiap kali ada serpihan elemen baru yang ditambahkan ke layar (baik di dasbor utama, *toolbar*, maupun *modal*).
  2. Saat terdeteksi, pengawas ini akan secara otomatis melibas sisa-sisa menu `<select>` kuno dan `<input type="time">` yang terlewat, mengubahnya menjadi *Custom UI* dan *Flatpickr* secara instan.
  3. Memanipulasi CSS memakai selektor `:has` mutakhir. Kini, kotak input pencarian transparan dicabut efek pendarannya, dan pendaran tersebut dialihkan ke cangkang pelindungnya (`.search-pill`). Hasilnya, pendaran biru mulus akan merambat menjiplak bentuk pil dengan sempurna saat diketik.
  4. **Aset:** Pembaruan cache ke versi pamungkas `?v=dark78`.

## 43. Pembasmian Ikon OS Bawaan & Penyelamatan Tata Letak Toolbar
- **Konteks:** *Global Observer* di tahap 42 terbukti terlalu agresif. Saat ia melibas menu `Select` di barisan *Toolbar*, bingkai *Custom Select* yang memiliki atribut `width: 100%` memaksa setiap menu turun ke baris baru dan menumpuk bertingkat (menghancurkan tatanan sejajar/inline). Selain itu, Windows bersikeras menindih input waktu `type="time"` dengan ikon jam miliknya sehingga Flatpickr menolak beroperasi di kolom tersebut.
- **Solusi (Layout & Type Stripping):**
  1. Menyesuaikan CSS cangkang *Custom Select* khusus di dalam ranah `.toolbar`. Atribut paksa `width: 100%` dicabut, dan dialihkan menjadi `flex: 1 1 120px` agar mereka bisa berdampingan akur berbagi ruang horizontal dengan damai.
  2. Melakukan manipulasi kotor namun brilian di jantung JavaScript: sebelum Flatpickr dipanggil, mesin secara paksa mencabut atribut `type="time"` dan `type="date"`, menurunkannya derajatnya menjadi sekadar `type="text"`. Ini mengebiri hak istimewa antarmuka OS bawaan untuk merender ikon jam/kalendernya, sehingga Flatpickr bebas meluncur tanpa pesaing.
  3. Memastikan Flatpickr dalam *dark mode* lebih sempurna (popup diinversi cerah dengan `filter` lanjutan).
  4. **Aset:** Peluncuran kilat versi `dark79`.

## 44. Dominasi Kotak Pencarian & Tatanan Lentur Filter Toolbar
- **Konteks:** Menjejalkan 1 kolom pencarian, 1 kotak tanggal, dan 3 kotak penyaring (*select*) dalam satu baris datar menyebabkan kotak pencarian kekurangan oksigen. Akibatnya, panjang kolom pencarian menjadi sangat sempit hingga tulisan *placeholder* pelunjuknya terpotong paksa di tengah jalan (*nabrak*).
- **Solusi (Flexbox Dominance):**
  1. Memberikan rasio elastisitas masif (`flex: 10 1 250px`) pada pil pencarian di `.toolbar`, memaksanya untuk menuntut minimal 50%-75% ruang dari total lebar layar.
  2. Sementara sisa kotak filter (*Select* dan Tanggal) diberi kelenturan normal (`flex: 1 1 120px`). Hal ini menjamin bahwa jika ruang sisa di baris pertama tidak muat menampung keempat filter ini, mereka akan dengan cerdas turun (*wrap*) membentuk baris kedua yang rapi di bawah kotak pencarian, menghasilkan struktur 2-baris klasik yang elegan.
  3. Placeholder `Search project/task/activity...` kini memiliki bentangan yang sangat luas untuk bernapas tanpa terpotong!
  4. **Aset:** Versi stabil terkunci pada `dark80`.

## 45. Optimasi Desain Minimalis (Lean 1-Row Layout)
- **Konteks:** Meskipun solusi membagi saringan (*filter*) ke dalam 2 baris (operasi 44) berhasil mencegah teks pencarian terpotong, desain tersebut mengonsumsi terlalu banyak ruang vertikal yang tidak efisien (*clunky*).
- **Solusi (Lean Optimization):**
  1. Memangkas panduan teks di dalam kotak pencarian (*placeholder*) dari "Search project/task/activity..." yang terlalu panjang menjadi sekadar "Search...". Langkah brilian ini secara drastis mengurangi kebutuhan ruang minimal (*min-content*) dari elemen pencarian.
  2. Mencabut pengaturan agresif `flex: 10` dan mengembalikannya ke komposisi rasio normal yang berimbang. Kotak pencarian kini cukup diberi fleksibilitas menengah yang memungkinkannya berdampingan sebaris (*1-row inline*) dengan 4 filter lainnya tanpa saling menabrak.
  3. Hasil akhir: Ruang layar (*screen real estate*) tetap terpreservasi maksimal (lean), tanpa ada teks panduan yang berjatuhan keluar batas.
  4. **Aset:** Peluncuran kilat versi `dark81`.

## 46. Ekualisasi Ketinggian Menu Presisi 40px (Toolbar Height Equality)
- **Konteks:** Meskipun sudah berada dalam satu baris datar yang rapi, ketinggian elemen-elemen di *toolbar* masih tidak seimbang. Kotak pencarian berbentuk pil bundar (div) dan kotak tanggal (input) memiliki selisih beberapa piksel dengan *Custom Select* (button) yang ada di sebelah kanannya.
- **Solusi (Pixel Perfect Alignment):**
  1. Menyeragamkan ketinggian semua penghuni *toolbar* (`.search-pill`, `#listDate`, `.custom-sel-trigger`) menjadi angka mati yang sama persis: `height: 40px`.
  2. Menerapkan `box-sizing: border-box` yang ketat agar tidak ada satu pun *padding* maupun garis tepi yang menipu batas visualnya.
  3. Kini *toolbar* memiliki garis cakrawala atas dan bawah yang 100% rata tanpa jomplang sedikit pun.
  4. **Aset:** Pembaruan CSS menuju versi `dark82`.

## 47. Efisiensi Teks Tab Navigasi (Eisenhower)
- **Konteks:** Nama tab "Matriks Eisenhower" terlalu panjang, memakan ruang horizontal yang berharga di deretan menu atas tanpa memberikan tambahan nilai fungsional yang berarti.
- **Solusi (Text Truncation/Simplification):**
  1. Memangkas string "Matriks Eisenhower" menjadi murni "Eisenhower" di dalam sistem rendering tab navigasi.
  2. Hasilnya, deretan tombol tab atas menjadi lebih ringkas dan lega.
  3. **Aset:** Versi stabil terkunci pada `dark83`.

## 48. Perombakan Estetika Focus Timer (Premium UI)
- **Konteks:** Tampilan *Focus Timer (Fullscreen)* sangat suram dengan latar belakang warna hitam pekat statis (#000), font waktu yang kasar, serta deretan tombol fungsi (*Start, Pause, Done, Fullscreen*) yang terlihat sangat kaku dan menggunakan ikon karakter HTML primitif (&#9654;).
- **Solusi (UI Overhaul):**
  1. **Dynamic Background:** Memusnahkan latar hitam (#000) dan menggantinya dengan `radial-gradient` yang berpusat di tengah layar. Warna gradasi akan dinamis menyesuaikan tema aplikasi (`var(--bg)` dan `var(--surface)`). Jika terang, ia akan memancarkan gradasi putih-abu elegan; jika gelap, ia akan memancarkan gradasi abu-hitam mewah ala *cinematic mode*.
  2. **Typography & Shadows:** Angka timer diberikan efek *glow/shadow* tebal dan tipe *tabular-nums* agar detiknya tidak bergoyang (*jitter*) saat berjalan.
  3. **Premium Glassmorphism Buttons:** Tombol-tombol dirombak total menggunakan struktur HTML baru berserta **Ikon SVG asli** yang tajam (Play, Pause, Check, Shrink). 
  4. Efek *hover* pada tombol kini mengangkat elemen (`translateY`) disertai dengan bayangan menyebar (*box-shadow spread*) dan latar transparan tembus pandang (*backdrop-filter blur*), memberikan kesan desain material *glassmorphism* kelas atas layaknya iOS.
  5. **Aset:** Pembaruan antarmuka menyeluruh dalam `dark84`.

## 49. Koreksi Luapan Font Focus Timer (*Nusruk*)
- **Konteks:** Ukuran *font* untuk jam dinding (*Focus Timer*) diatur menggunakan *clamp* dengan rasio lebar layar yang terlalu raksasa (`28vw`). Akibatnya, pada tampilan desktop, teks yang memuat 8 karakter waktu (`HH:MM:SS`) meluap keluar layar hingga menabrak/terpotong pinggiran jendela (*nusruk*).
- **Solusi:** 
  1. Mengerem agresivitas skala *font* dengan menurunkan rasionya dari `28vw` menjadi `16vw` yang jauh lebih waras.
  2. Batas atas (*max clamp size*) juga diturunkan dari `450px` ke `250px`. 
  3. Hasilnya, seberapapun lebarnya layar direntangkan, ke-8 deret karakter waktu dijamin selalu termuat utuh di tengah layar tanpa menyentuh jurang (*edge*).
  4. **Aset:** Modifikasi dikunci di peluncuran `dark85`.

## 50. Validasi Konfigurasi AI & Pemusnahan Kartu Backup
- **Konteks:** Terdapat keraguan apakah menu **AI Agent Configuration** di Settings berfungsi atau sekadar *dummy UI*, serta keberadaan menu **System Backup** yang dirasa usang dan tidak relevan lagi dengan alur kerja pengguna saat ini.
- **Investigasi:** Pemeriksaan terhadap blok `renderSettings` membuktikan bahwa *form* AI Agent memiliki logika pengiriman otentik (`POST /api/config`) dan tombol validasi koneksi (`/api/ai/test-deepseek`) yang sepenuhnya aktif. Fitur AI ini bukan barang rongsokan.
- **Solusi:**
  1. Memusnahkan blok kartu **System Backup** dari fungsi `renderSettings()` agar antarmuka pengaturan jauh lebih bersih dan bebas dari fitur mati (*clutter*).
  2. Memastikan konfigurasi AI Agent dibiarkan tetap kokoh berdiri karena statusnya yang masih *live*.
  3. **Aset:** Perampingan ini diterbitkan di rilis `dark86`.

## 51. Resolusi Dimensi (Width) pada Kartu Routine Mobile
- **Konteks:** Di mode mobile (layar sempit), kartu rutinitas di "Area & Routine Hari Ini" (Command Day) hanya merentang setengah layar (terpotong 50%), menyisakan ruang kosong di kanan dan merusak keterbacaan teks.
- **Solusi:** 
  1. Merombak pembungkus \<div class="routine-grid list">\ dengan injeksi paksa \display: flex; flex-direction: column; width: 100%; align-items: stretch;\ di \pp-v1.1.js\.
  2. Ini menjamin setiap baris rutinitas meregang 100% dari tepi kiri ke kanan tanpa dipaksa masuk ke dalam kolom semu.
  3. **Aset:** Modifikasi dikunci di peluncuran \dark87\.

## 52. Presisi Tata Letak (Alignment) Dropdown Focus Timer
- **Konteks:** Antarmuka \Custom Select\ di Focus Timer memiliki teks pilihan yang menempel di kiri, sementara judul \label\ menempel di tengah (tidak sejajar). Pengaturan \	ext-align: center\ pada \<select>\ tidak berguna karena telah ditimpa oleh struktur \Flexbox\ kustom dari JavaScript.
- **Solusi:**
  1. Menyuntikkan trik siluman CSS murni menggunakan \::before\ berukuran \16px\ pada kelas \.focus-field .custom-sel-trigger\. 
  2. Karena struktur menggunakan \justify-content: space-between\, penambahan elemen kosong di kiri (yang selebar ikon panah di kanan) akan mendesak teks pilihan ke titik **tengah absolut**.
  3. Memisahkan gaya \.custom-sel-options\ (daftar pilihan yang terbuka) agar tetap \	ext-align: left\ demi kenyamanan membaca teks panjang.
  4. **Aset:** Modifikasi dikunci di peluncuran \dark88\.

## 53. Harmonisasi Modul Metrik Harian (Grid Stats Uniformity)
- **Konteks:** Status beban kerja (misal: "Cukup padat") menggunakan desain lencana (badge) abu-abu, sangat kontras dengan saudara-saudaranya (Timebox, Estimasi, Realisasi) yang menggunakan tipografi teks tebal (\<b>\). Selain itu, skor mingguan Routine Monitor mojok sendirian sebagai lencana di tajuk kartu (header).
- **Solusi (UI Polish):**
  1. **Workload Status:** Membongkar lencana abu-abu tersebut dan menggantinya menjadi tag \<b>\ berukuran \20px\. Jika beban mencapai level "Berat", angka ditebalkan dengan warna merah (\ar(--danger)\). Kini ia selaras sebagai kotak metrik ke-4.
  2. **Routine Monitor:** Menarik turun lencana "Minggu ini" dari tajuk (*header*) dan memasukkannya secara struktural ke dalam *Grid Stats*. Menata tata letak menjadi 5 blok dengan elemen "Missed" dipaksa membentang penuh 2 kolom (\grid-column: 1 / -1;\) di dasar matriks.
  3. Hasil akhirnya, semua metrik dan indikator kunci kini seragam dan konsisten sebagai blok statistik!
  4. **Aset:** Modifikasi dikunci di peluncuran \dark89\.
