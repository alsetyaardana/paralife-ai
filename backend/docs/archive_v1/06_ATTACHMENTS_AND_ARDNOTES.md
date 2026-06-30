# 06 — Attachments and Ardnotes

## Storage

Binary file tidak disimpan sebagai BLOB SQLite.

```text
/app/data/uploads/YYYY/MM/
```

SQLite hanya menyimpan metadata.

## Attachment entity

- project
- task
- activity
- note

## Preview

Preview langsung:

- image
- PDF
- text-compatible formats yang diizinkan

Office documents:

- download
- preview native belum menjadi prioritas

## Public media

File note hanya boleh diakses publik bila parent note:

- status = published
- visibility = public

Mengetahui UUID attachment tidak boleh cukup untuk membuka private file.

## Ardnotes

Ardnotes digunakan untuk:

- diary
- journal
- insight
- technical note
- draft blog
- public blog

Editor menggunakan Markdown.

Insert image menghasilkan referensi:

```markdown
![file](/media/attachment-id)
```

## Backup

Full backup wajib mencakup:

- consistent SQLite snapshot
- uploads directory
- manifest

JSON export bukan pengganti full backup.
