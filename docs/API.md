# API

REST, prefix `/api/v1`. Swagger di `/api/docs` di luar production
(atur dengan `SWAGGER_ENABLED`).

## Format response

Sukses:

```json
{ "success": true, "message": "Sistem sehat", "data": {}, "meta": null }
```

Gagal:

```json
{ "success": false, "message": "Validation failed", "error": { "code": "VALIDATION_ERROR", "details": [] } }
```

Daftar nilai `error.code` ada di `packages/shared/src/constants/error-codes.ts`.
Controller cukup mengembalikan data; interceptor membungkusnya. Atur `message` dengan
`@ResponseMessage()`. Error internal tidak mengirim detail ke client.
Bentuk `data` ada di `packages/shared/src/types/workload.ts`, bentuk request di
`packages/validation`.

## Akses

- Semua endpoint butuh sesi (cookie HttpOnly), kecuali yang ditandai publik.
- Request selain GET wajib header `X-Requested-With: rqc-web` dan Origin yang terdaftar.
  Karena itu tombol "Try it out" Swagger untuk POST/PATCH/DELETE ditolak.
- Login gagal dibatasi 10 kali per NIK dan 100 kali per IP dalam 15 menit.
- `/workload/*` hanya untuk role `RQC`, dan hanya data milik sendiri.
- `/md-calibration/*` hanya untuk role `RQC`; sesi kalibrasi terikat mesin, user, dan tanggal.

## Endpoint

| Method | Path | Keterangan |
| --- | --- | --- |
| GET | `/health` | Publik. 503 `DATABASE_UNAVAILABLE` bila database mati |
| POST | `/auth/login` | Publik. `{ nik, password }` |
| POST | `/auth/logout` | Publik |
| GET | `/auth/me` | Pengguna yang sedang login |
| GET | `/workload/today` | Checklist hari ini dan daftar Factory |
| GET | `/workload/history` | `from`, `to`, `status`, `page`, `limit` |
| POST | `/workload/daily` | `{ cells: [{ factoryId, cellNumber }] }`; buat atau tambah Cell |
| GET | `/workload/daily/:id` | Detail checklist |
| PATCH | `/workload/cells/:id` | `{ model }` dari daftar Model global (null = kosongkan); pilihan hanya menyimpan Model. `{ poMasterId }` lama tetap didukung |
| DELETE | `/workload/cells/:id` | Hapus Cell yang belum dikirim |
| GET | `/workload/cells/:id/model-options` | Model unik dari seluruh master, tidak terikat Factory/Cell; `q` mencari awalan Model tanpa membedakan kapital |
| GET | `/workload/cells/:id/po-options` | Endpoint lama; `q` mencari awalan Model. Tanpa `q`: PO untuk Cell itu |
| POST | `/workload/cells/:id/submit` | Kirim satu Cell; 422 bila ada point belum lengkap |
| GET | `/workload/defects` | Master defect (area, nama, deskripsi) |
| PATCH | `/workload/items/:id` | `{ result?, remarks? }` |
| POST | `/workload/items/:id/findings` | Tambah Defect Finding |
| PATCH, DELETE | `/workload/findings/:id` | `{ defectName?, qty? }`; nama harus ada di master defect untuk area point |
| POST | `/workload/findings/:id/photos` | multipart, field `photo`: JPG, PNG, WEBP |
| GET, DELETE | `/workload/photos/:id` | Unduh atau hapus foto |
| GET | `/md-calibration/machines/:code` | Cari mesin berdasarkan `qr_code` atau serial number; sertakan sesi hari ini bila ada |
| POST | `/md-calibration/sessions` | `{ machineId }`; buat atau lanjutkan sesi hari ini |
| GET | `/md-calibration/sessions/:id` | Jadwal dan hasil slot sesi milik user |
| POST | `/md-calibration/slots/:id/start` | Mulai slot kalibrasi |
| PATCH | `/md-calibration/slots/:id` | Kirim 5 hasil kalibrasi; remarks wajib jika ada FAIL/NOT OK |
| POST | `/md-calibration/slots/:id/photos` | Foto opsional, multipart field `photo`: JPG, PNG, WEBP |
| GET | `/md-calibration/photos/:id` | Unduh foto slot |

Setiap perubahan checklist mengembalikan checklist terbaru. Setiap Cell dikirim sendiri;
Cell yang sudah dikirim tidak bisa diubah atau dihapus (409). Checklist berstatus
`SUBMITTED` setelah semua Cell-nya dikirim, dan kembali `DRAFT` bila Cell baru ditambahkan.

## MD Calibration

Slot harian dimulai pukul 07:00 dan berakhir pukul 17:00. Setiap slot memuat Acrylic,
Ferrous, Ferrous & Acrylic, Non Ferrous, dan Conditional Machine. Slot yang sudah
dikirim tidak dapat diubah.

## Master Mesin MD (Admin)

`GET /admin/md-machines` menyediakan daftar mesin dengan filter `q`, `page`, dan `limit`.
`POST /admin/md-machines/import` menerima workbook `.xlsx` pada field `file`. Header
baris pertama dapat menggunakan header workbook `TYPE`, `AREA CALIBRATION`,
`FILE CERTIFICATION`, `IMAGE`, `SERIAL NUMB`, `BARCODE`, `BARCODE VIEW REPORT`,
`FACTORY`, `CELL`, `BUILDING`, atau header snake_case yang sesuai. Serial number wajib;
barcode/QR yang kosong memakai serial number. Baris tanpa serial dilewati dan dilaporkan.
Import menambah mesin baru dan memperbarui mesin dengan serial number yang sama.

## Master User (Admin)

Endpoint berikut hanya dapat diakses role `ADMIN`. Password tidak pernah dikembalikan
oleh API. Akun dinonaktifkan lewat `isActive` agar riwayat checklist tetap tersimpan.

| Method | Path | Keterangan |
| --- | --- | --- |
| GET | `/admin/users` | Daftar user; filter `q`, `page`, `limit` |
| POST | `/admin/users` | `{ nik, name, role, isActive, password }`; password minimal 8 karakter |
| PATCH | `/admin/users/:id` | Ubah NIK, nama, role, status; `password` opsional untuk reset |

Perubahan password, role, atau status aktif mengakhiri sesi user tersebut. Admin tidak
dapat menonaktifkan atau mengubah perannya sendiri, maupun menonaktifkan Admin aktif terakhir.

## Aturan kelengkapan point

Ditentukan di `apps/api/src/modules/workload/item-issues.ts`.

Semua point memakai pilihan Follow SOP: OK, NOT OK, atau NA.

| Jenis | OK | NOT OK | NA |
| --- | --- | --- | --- |
| Standard SOP | Remarks opsional | Remarks wajib | Tanpa remarks |
| Validation SOP | Remarks opsional | Tanpa remarks; minimal 1 defect (nama dari master, qty, foto) | Tanpa remarks |

Remarks yang tidak berlaku dikosongkan server saat hasil diubah.

## CORS

Hanya origin pada `WEB_ORIGIN` (boleh beberapa, dipisah koma), dengan credentials.
