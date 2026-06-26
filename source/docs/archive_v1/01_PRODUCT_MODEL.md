# 01 — Product Model

Kendali memiliki tiga area utama.

```text
Kendali
├── Workspace
│   └── Category
│       ├── Project
│       │   └── Task
│       └── Activity
├── Ardspace
│   ├── Project
│   │   └── Task
│   └── Activity
└── Ardnotes
    ├── Internal writing
    └── Public writing
```

## Definisi objek

### Category

Menjawab:

> Pekerjaan ini berada dalam area atau konteks tanggung jawab apa?

Category harus stabil dan tidak berubah hanya karena bentuk pekerjaannya kecil atau besar.

### Project

Menjawab:

> Outcome besar apa yang sedang dicapai melalui beberapa langkah?

Karakteristik:

- multi-step
- lebih dari satu sesi
- memiliki output akhir
- dapat memiliki dependency, approval, atau revisi
- memiliki Task
- memiliki progress dan status

### Task

Langkah konkret yang selalu berada di bawah Project.

Task tidak boleh menjadi standalone.

### Activity

Pekerjaan standalone yang:

- tidak membutuhkan child task
- biasanya selesai dalam satu sesi atau satu event
- tetap memiliki status, quadrant, timebox, notes, estimate, dan actual
- dapat berupa meeting, product update, simple sizing, event attendance, atau general task

### Ardnotes

Konten tulisan. Tidak boleh dicampur dengan Task atau Activity.

## Satu mesin, dua konteks

Workspace dan Ardspace memakai model Project/Task/Activity yang sama, tetapi `module` memisahkan konteksnya.
