# Image-Based Deployment Method — Paralife AI

Metode deploy/migrasi pakai pre-built Docker image (bukan `git clone` + `docker build` di server target). Build image di mesin dev (laptop/WSL2), transfer sebagai file, load di server tujuan.

## Kenapa bukan build langsung di server

- Server target (VPS 2GB RAM) gak punya cukup resource buat build image dengan nyaman berdampingan sama proses lain yang jalan.
- Build environment yang gak konsisten antar server bisa menghasilkan image berbeda dari yang sudah diuji.
- Server produksi seharusnya cuma menjalankan image yang sudah diverifikasi, bukan jadi tempat compile/build.

## Prasyarat

- Docker Desktop/Engine di mesin dev, arsitektur target **harus** sama dengan arsitektur server (cek `uname -m` di server: harus `x86_64` untuk image `linux/amd64`).
- Akses ke repo source code (untuk checkout commit SHA yang mau di-deploy).
- SSH access ke server tujuan.

## Langkah 1 — Build image di mesin dev

```bash
cd <path-repo>
git fetch origin
git status               # pastikan working tree bersih sebelum checkout
git checkout <commit-sha>  # commit persis yang mau di-deploy, bukan branch
docker build -f <path-dockerfile> -t <nama-image>:<tag> .
git checkout main        # balik ke branch kerja setelah build selesai
```

Catatan: checkout SHA persis (bukan branch) memastikan source code yang di-build identik dengan yang sudah divalidasi/diaudit sebelumnya — bukan versi terbaru yang mungkin belum di-deploy.

## Langkah 2 — Verifikasi image sebelum transfer

```bash
docker images --no-trunc <nama-image>:<tag>
```

Bandingkan `IMAGE ID` dengan referensi (misal dari audit sebelumnya). Kalau beda tapi source dan versi dependency sama persis (cek dengan `docker run --rm <image> python -m pip freeze` atau setara), itu wajar — Docker image ID tidak selalu reproducible byte-for-byte antar waktu/environment build meski isi funsional identik. Jangan asumsikan mismatch = rusak; verifikasi isi (dependency versions, size masuk akal) sebelum lanjut atau membatalkan proses.

## Langkah 3 — Package dan transfer

```bash
docker save <nama-image>:<tag> | gzip > <nama-image>.tar.gz
sha256sum <nama-image>.tar.gz    # checksum buat verifikasi transfer gak korup

scp <nama-image>.tar.gz <user>@<server>:~/app/<project>/
```

## Langkah 4 — Load dan verifikasi di server

```bash
ssh <user>@<server>
cd ~/app/<project>
gunzip -c <nama-image>.tar.gz | docker load
docker images --no-trunc <nama-image>:<tag>
```

Image ID di server harus sama persis dengan yang di mesin dev (transfer via save/load tidak boleh mengubah konten). Kalau beda di sini, itu tanda transfer korup — cek ulang checksum.

## Langkah 5 — Config dan secret (terpisah dari image)

Image cuma berisi kode aplikasi (baked-in via `COPY` saat build). Config dan secret **tidak** ikut ke dalam image, harus ditransfer terpisah, idealnya langsung server-ke-server (bukan singgah di laptop):

```bash
# Dari server lama/sumber, langsung ke server baru:
scp -3 <path>/.env.production <user>@<server-baru>:<path-tujuan>/.env.production
```

File `.env.production` harus permission `600` di kedua sisi. Perhatikan path yang direferensikan compose file (`env_file:` bisa relatif ke lokasi compose.yaml — pastikan path relatifnya cocok dengan struktur folder di server baru).

## Langkah 6 — Restore data runtime (kalau migrasi, bukan fresh deploy)

Data (database, file upload) hidup di **Docker volume**, bukan di dalam image dan bukan di folder kode. Untuk migrasi, restore data setelah volume terbentuk tapi sebelum container dijalankan:

```bash
# Buat volume tanpa start container:
docker compose up --no-start
docker volume ls | grep <project>

# Copy data ke volume (container harus dalam kondisi stop di sisi manapun sumber datanya diambil):
sudo cp <path-backup>/app.db /var/lib/docker/volumes/<nama-volume-data>/_data/
sudo chown <uid>:<gid> /var/lib/docker/volumes/<nama-volume-data>/_data/app.db

sudo tar -xzf <path-backup>/uploads.tar.gz -C /var/lib/docker/volumes/<nama-volume-uploads>/_data/
sudo chown -R <uid>:<gid> /var/lib/docker/volumes/<nama-volume-uploads>/_data/

# Baru start:
docker compose start
```

`<uid>:<gid>` harus cocok dengan user non-root yang dipakai di dalam container (cek `USER` di Dockerfile).

## Langkah 7 — Validasi

```bash
docker compose ps                     # status healthy
curl -s http://127.0.0.1:<port>/health

# Kalau ada tabel/data yang bisa dihitung, bandingkan count-nya dengan baseline sebelum migrasi
docker exec <container> python -c "..."   # sanity check jumlah row, integrity_check DB, dst
```

## Yin-yang metode ini

**Plus:**
- Image yang jalan di produksi = persis yang sudah diverifikasi, tidak ada risiko "build environment beda menghasilkan hasil beda" di server produksi
- Server target tidak butuh source code/toolchain build sama sekali, permukaan attack lebih kecil
- Rollback gampang: simpan image lama + tarball-nya, tinggal `docker load` ulang kalau perlu

**Minus / trade-off:**
- Butuh langkah manual ekstra (save, transfer, load) dibanding `docker build` langsung di server — lebih banyak titik kegagalan (transfer korup, checksum, dll), walau masing-masing gampang dicek
- Image ID tidak reproducible byte-for-byte antar build — perlu proses verifikasi isi (bukan cuma cocokin hash) supaya yakin image benar-benar sama secara fungsional
- Data (volume) dan config (env, secret) tetap harus dikelola dan ditransfer terpisah dari image — metode ini menyelesaikan "pemindahan kode", bukan "pemindahan aplikasi" secara keseluruhan
