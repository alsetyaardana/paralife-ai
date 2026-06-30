# 02 — Category, Project, Activity, dan Work Type

## Aturan utama

```text
Category = area/konteks
Project  = outcome besar dan multi-step
Task     = langkah di dalam Project
Activity = pekerjaan standalone
Work Type = bentuk pekerjaan
```

## Category Workspace yang disarankan

- Customer & Opportunity
- Principal & Product
- Internal Operations
- Enablement & Training
- Event & Marketing
- Research & Lab

Category seperti `Sizing` atau `Proof of Concept` tidak disarankan karena keduanya adalah Work Type, bukan area tanggung jawab.

## Menentukan Project atau Activity

Jadikan Project bila minimal dua kondisi berikut terpenuhi:

- membutuhkan lebih dari satu sesi
- memiliki tiga atau lebih langkah
- membutuhkan approval atau revisi
- melibatkan beberapa pihak
- memiliki deliverable besar
- perlu dipantau progresnya

Jika tidak, gunakan Activity.

## Contoh Sizing

### Sizing kecil sebagai Activity

```text
Category: Customer & Opportunity
Activity: [SIZE] Convert Huawei S5735 ke Maipu — Channel Diana
Estimate: 30 menit
Outcome: model pengganti dan quantity sudah dikirim
```

### Sizing kompleks sebagai Project

```text
Category: Customer & Opportunity
Project: [SIZE] Customer ABC — Data Center Solution
Tasks:
- kumpulkan requirement
- validasi topology
- mapping product
- susun BoM
- hitung license/support
- internal review
- revisi
- kirim final
```

## Contoh POC

POC biasanya Project:

```text
Category: Customer & Opportunity
Project: [POC] Smallworld PNI — Maipu HCI
Tasks:
- requirement
- briefing scenario
- staging
- installation
- migration
- testing
- documentation
- closing
```

## Contoh Meeting

Meeting biasanya Activity.

Bila meeting terkait project:

- meeting tetap Activity
- follow-up menjadi Task pada Project
- V2 disarankan menambah `related_project_id` pada Activity

## Contoh Product Update

Product update singkat:

- Activity di Principal & Product

Enablement lengkap:

- Project dengan task review, test, update material, dan sharing

## Prefix saat ini

Sebelum field Work Type formal tersedia, gunakan prefix:

- `[POC]`
- `[SIZE]`
- `[MEETING]`
- `[UPDATE]`
- `[TRAINING]`
- `[DEMO]`
- `[EVENT]`
- `[RESEARCH]`

## Rekomendasi schema V2

Jangan mengubah makna Category.

Pertimbangkan:

- menambah `work_type` pada Project
- mempertahankan `activity_type` untuk backward compatibility
- menampilkan keduanya sebagai label UI `Work Type`
- menambah `related_project_id` nullable pada Activity
