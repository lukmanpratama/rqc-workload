# Database

PostgreSQL 18, database `rqc_workload_db`, ORM Drizzle.
Schema: `apps/api/src/database/schema/`. Migrasi: `apps/api/drizzle/`.

## Alur perubahan schema

1. Ubah schema di `apps/api/src/database/schema/`.
2. `pnpm db:generate`, lalu tinjau SQL yang dihasilkan.
3. `pnpm db:migrate`.
4. Perbarui dokumen ini.

Struktur production tidak boleh diubah manual.

## Tabel

| Tabel | Isi |
| --- | --- |
| `users` | NIK, nama, role (`ADMIN`, `RQC`, `SPV`), hash password |
| `sessions` | Sesi login; hanya HMAC token yang disimpan |
| `factories`, `cells` | Factory 1-4; Cell dibuat saat pertama kali dipilih RQC |
| `activities`, `activity_schedules` | Master checklist dan jam pelaksanaannya |
| `daily_checklists` | Satu per RQC per tanggal, `DRAFT` atau `SUBMITTED` |
| `daily_cell_checks` | Cell dalam checklist, salinan PO, Article, Model, Destination dari master, `submitted_at` |
| `checklist_items` | Hasil per point, menyalin teks aktivitas saat dibuat |
| `validation_findings`, `defect_photos` | Defect dan foto untuk point validasi |
| `po_masters` | Master PO: unik per PO + Article, dengan kode Cell (contoh `F2-14`) |
| `defect_masters` | Master defect per area (Cutting, Sewing, Assembly) |

Belum dibuat: `rqc_assignments` (RQC memilih Cell sendiri), `audit_logs`.
Kolom `validation_findings.description` tidak dipakai lagi.
Role disimpan sebagai enum, belum tabel `roles`.

## Constraint

| Tabel | Unik berdasarkan |
| --- | --- |
| `daily_checklists` | `user_id`, `checklist_date` |
| `daily_cell_checks` | `daily_checklist_id`, `cell_id` |
| `checklist_items` | `daily_cell_check_id`, `activity_schedule_id` |

- Aktivitas yang sama pada jam berbeda punya `activity_schedule_id` berbeda.
- Defect hanya untuk aktivitas bertipe `VALIDATION`.
- Riwayat tetap terbaca walaupun master berubah.

## Mengisi data

| Perintah | Fungsi |
| --- | --- |
| `pnpm db:seed` | Factory dan master checklist dari `database/seed/checklist-template.ts` |
| `pnpm db:import-users "<file.xlsx>"` | User dari kolom NIK, NAME, ROLE, PASSWORD |
| `pnpm db:import-po "<file.csv>"` | Master PO dari kolom PO, ARTIKEL, MODEL, DESTINATION, CELL, FACTORY |
| `pnpm db:import-defects "<file.csv>"` | Master defect dari kolom Area, Defect Name, Deskripsi |
| `pnpm db:seed:dev` | Akun uji NIK 999001, khusus development |

Import master mengganti seluruh isi master lama. CSV boleh dipisah `;` atau `,`, dan
boleh disimpan Excel sebagai UTF-8 maupun Windows-1252. Checklist yang sudah terisi
tidak berubah karena nilainya disalin saat dipilih.

Import ulang memperbarui nama dan role. Password lama dipertahankan kecuali diberi
`--reset-password`. File Excel berisi data karyawan: jangan dimasukkan ke repository.
