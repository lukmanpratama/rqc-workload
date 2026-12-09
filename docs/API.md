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
- Login gagal dibatasi 10 kali per NIK dari IP yang sama dan 100 kali per IP dalam 15 menit.
  Salah memasukkan password saat ini di ganti password ikut dihitung.
- Selama `mustChangePassword` bernilai `true`, semua endpoint selain `/auth/me`,
  `/auth/change-password`, dan `/auth/logout` menolak dengan 403 `PASSWORD_CHANGE_REQUIRED`.
- `/workload/*` hanya untuk role `RQC`, dan hanya data milik sendiri (data RQC lain: 404).

## Endpoint

| Method | Path | Keterangan |
| --- | --- | --- |
| GET | `/health` | Publik. 503 `DATABASE_UNAVAILABLE` bila database mati |
| POST | `/auth/login` | Publik. `{ nik, password }` |
| POST | `/auth/logout` | Publik |
| GET | `/auth/me` | Pengguna yang sedang login, termasuk `mustChangePassword` |
| POST | `/auth/change-password` | `{ currentPassword, newPassword }`; mencabut semua sesi lalu membuat sesi baru |
| GET | `/workload/today` | Checklist hari ini dan daftar Factory |
| GET | `/workload/history` | `from`, `to`, `status`, `page`, `limit` |
| POST | `/workload/daily` | `{ cells: [{ factoryId, cellNumber }] }`; buat atau tambah Cell |
| GET | `/workload/daily/:id` | Detail checklist |
| POST | `/workload/daily/:id/submit` | 422 bila ada point belum lengkap |
| PATCH, DELETE | `/workload/cells/:id` | Informasi produksi; hapus Cell |
| PATCH | `/workload/items/:id` | `{ result?, remarks? }` |
| POST | `/workload/items/:id/findings` | Tambah Defect Finding |
| PATCH, DELETE | `/workload/findings/:id` | `{ defectName?, qty?, description? }` |
| POST | `/workload/findings/:id/photos` | multipart, field `photo`: JPG, PNG, WEBP |
| GET, DELETE | `/workload/photos/:id` | Unduh atau hapus foto |

Setiap perubahan checklist mengembalikan checklist terbaru. Setelah dikirim, checklist
tidak bisa diubah (409).

## Aturan kelengkapan point

Ditentukan di `apps/api/src/modules/workload/item-issues.ts`.

| Jenis | OK | NOT OK | NA |
| --- | --- | --- | --- |
| Standard SOP | - | Remarks | Remarks |
| Validation SOP | - | Remarks, minimal 1 defect (nama, qty, deskripsi, foto) | Remarks |

## CORS

Hanya origin pada `WEB_ORIGIN` (boleh beberapa, dipisah koma), dengan credentials.
