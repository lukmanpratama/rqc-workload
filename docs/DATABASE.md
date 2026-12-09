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
| `users` | NIK, nama, role (`ADMIN`, `RQC`, `SPV`), hash password, `must_change_password` |
| `sessions` | Sesi login; hanya HMAC token yang disimpan |
| `factories`, `cells` | Factory 1-4; Cell dibuat saat pertama kali dipilih RQC |
| `activities`, `activity_schedules` | Master checklist dan jam pelaksanaannya |
| `daily_checklists` | Satu per RQC per tanggal, `DRAFT` atau `SUBMITTED` |
| `daily_cell_checks` | Cell dalam checklist, berikut PO, Article, Model, Destination |
| `checklist_items` | Hasil per point, menyalin teks aktivitas saat dibuat |
| `validation_findings`, `defect_photos` | Defect dan foto untuk point validasi |

Belum dibuat: `rqc_assignments` (RQC memilih Cell sendiri), `production_orders`,
`defect_categories`, `defects` (nama defect diketik bebas), `audit_logs`.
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
| `pnpm db:reset-password <NIK>` | Password sementara acak untuk satu user (lupa password) |
| `pnpm db:seed:dev` | Akun uji NIK 999001, khusus development |

Import ulang memperbarui nama dan role. Password lama dipertahankan kecuali diberi
`--reset-password`. File Excel berisi data karyawan: jangan dimasukkan ke repository.

Password dari import dan dari `db:reset-password` bersifat sementara:
`must_change_password` bernilai `true` dan pengguna wajib menggantinya sebelum bisa bekerja.
Reset juga mencabut semua sesi user tersebut. `db:reset-password` menampilkan password
sementara satu kali di layar; berikan langsung kepada pemiliknya.
