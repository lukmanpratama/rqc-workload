# Arsitektur

Modular monolith dalam Turborepo: `apps/web` (Vite lama), `apps/web-next` (Next.js App
Router preview), dan `apps/api` terpisah, satu API NestJS dengan modul domain per folder.

```text
Browser (apps/web atau apps/web-next) --REST /api/v1, cookie--> apps/api --Drizzle--> PostgreSQL
                                                    \--> file storage lokal (foto defect)
packages/shared, packages/validation dipakai web dan API
```

`apps/web-next` memetakan route Inline Inspection ke App Router dan menggunakan kembali
fitur React yang ada di `apps/web/src`. Adapter `react-router` meneruskan navigasi ke
Next.js selama masa port. Vite tetap menjadi frontend utama sampai route dan alur
pengguna lolos uji kesetaraan; kedua frontend memakai API dan database yang sama.
Untuk uji container, profile Compose `next` membangun Next.js standalone pada port
localhost 3000. Route proxy Vite tetap tidak berubah; profile `app` dan `next` dapat
diaktifkan bersama untuk perbandingan.

## Aturan batas

- Business logic, authorization, dan validasi penting hanya di API.
- Web mengambil data hanya lewat `apps/web/src/lib/api-client.ts`.
- Modul domain baru masuk `apps/api/src/modules/<nama>/` dan membawa dokumentasinya.

## Modul yang ada

| Modul | Isi |
| --- | --- |
| `config` | Validasi environment saat startup (Zod) |
| `database` | Pool `pg`, Drizzle, migrasi, seed, import user |
| `common` | Format response, pagination, validasi Zod |
| `health` | `GET /health`, memeriksa koneksi database |
| `modules/auth` | Login NIK, sesi, CSRF, role, pembatasan percobaan |
| `modules/workload` | Daily Checklist, defect, submit, riwayat |
| `modules/file-storage` | Simpan dan baca foto di disk |
| web `features/auth` | Login, Profile, penjagaan route |
| web `features/dashboard` | Home |
| web `features/workload` | Layar Daily Checklist |
| web `features/history` | Riwayat dan detail |

Folder modul lain berisi `.gitkeep` dan diisi saat dikerjakan.

## Keputusan

| Keputusan | Alasan |
| --- | --- |
| Schema Drizzle hanya di `apps/api/src/database/schema` | Hanya API yang mengakses database; `packages/database` akan menduplikasi |
| TypeScript 6.0, bukan 7.0 | `typescript-eslint` dan `@nestjs/swagger` belum mendukung 7 |
| API dan shared packages ESM | NestJS 12 ESM |
| PWA Vite menggunakan `vite-plugin-pwa`; Next preview menyediakan manifest dan service worker sendiri | Kedua frontend berjalan paralel selama migrasi |
| Test API memakai Vitest + SWC | Menghasilkan metadata decorator |
| React Hook Form, ECharts, IndexedDB belum dipasang | Ditambahkan saat dipakai |

## Keputusan auth

- Sesi dibuat sendiri (token acak, HMAC-nya di tabel `sessions`) dan password memakai
  Argon2id bawaan Node 24.7+, tanpa dependency tambahan.
- Pembatasan login disimpan di memori: cukup untuk satu instance API. Redis belum dipakai.

## Belum dikerjakan

Master data dan monitoring untuk Admin/SPV, laporan, export, dan audit log.
Offline checklist belum disetujui.
