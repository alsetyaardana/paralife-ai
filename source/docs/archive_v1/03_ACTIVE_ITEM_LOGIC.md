# 03 — Active Item Logic

## Sumber kebenaran

Status dan quadrant adalah dua dimensi berbeda.

- Status menjawab tahap eksekusi.
- Quadrant menjawab priority.
- Menyelesaikan item tidak menghapus quadrant.

## Aturan wajib

```text
todo / doing → aktif
done         → selesai
```

Item aktif tampil pada:

- Eisenhower
- Fokus Hari Ini
- Timebox aktif
- Open count
- Doing count
- overdue aktif
- AI context untuk Plan My Day

Item selesai:

- tidak tampil pada view aktif di atas
- tetap muncul di Daftar sebagai histori
- tetap mempertahankan quadrant
- dapat muncul lagi jika status dikembalikan ke todo/doing

## Implementasi frontend saat ini

Helper:

```javascript
function activeItems(module) {
  return allItems(module).filter(item => item.status !== 'done');
}
```

`renderMatrix()` dan `renderTimebox()` wajib menggunakan `activeItems()`.

## Backend V2

Frontend filtering tidak cukup untuk semua flow.

Codex harus memastikan:

- AI Plan My Day tidak menerima item done
- endpoint summary tidak menghitung done sebagai open
- overdue mengecualikan done
- update status done pada Task dapat menyelaraskan progress ke 100 secara konsisten
- restore item mempunyai perilaku yang eksplisit

## Acceptance criteria

1. Task Q2 todo terlihat di Matrix.
2. Task diubah done.
3. Task hilang dari Matrix.
4. Task hilang dari Timebox aktif.
5. Task tetap ada di Daftar.
6. Task dikembalikan todo.
7. Task kembali ke Q2.
