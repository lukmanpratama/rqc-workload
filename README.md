# RQC Workload Checklist System

Aplikasi untuk mencatat dan memonitor aktivitas RQC per Cell.
Status: RQC bisa login, mengisi Daily Checklist (termasuk defect dan foto), mengirim, dan
melihat riwayat. Monitoring Admin/SPV dan laporan belum ada.

## Prasyarat

| Software | Versi |
| --- | --- |
| Node.js | 24 atau lebih baru (diuji dengan 26.13) |
| pnpm | 12.26.0 (`npm install -g pnpm@12.26.0`) |
| Docker Desktop | Untuk PostgreSQL |

## Menjalankan pertama kali

Dari root repository:

```powershell
pnpm install
```

```powershell
pnpm setup:env
```

```powershell
pnpm db:up
```

```powershell
pnpm db:migrate
```

```powershell
pnpm db:seed
```

```powershell
pnpm db:import-users "D:\DATA USER QDMS.xlsx"
```

```powershell
pnpm dev
```

`pnpm setup:env` membuat `.env`, `apps/api/.env`, dan `apps/web/.env` dengan password
database dan session secret acak. File yang sudah ada tidak diubah.

| Layanan | Alamat |
| --- | --- |
| Web | http://localhost:5173 |
| API | http://localhost:3001/api/v1 |
| Health check | http://localhost:3001/api/v1/health |
| Swagger (non-production) | http://localhost:3001/api/docs |
| PostgreSQL | 127.0.0.1:5432, database `rqc_workload_db` |

Login memakai NIK dan password dari data yang di-import. Password itu sementara:
saat pertama masuk, setiap pengguna wajib membuat password baru sebelum bisa mengisi
checklist. Pengguna yang lupa password diberi password sementara baru dengan
`pnpm db:reset-password <NIK>`.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `pnpm dev` | Web dan API bersamaan, termasuk watch shared packages |
| `pnpm build` | Build semua package dan aplikasi |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Pemeriksaan TypeScript strict |
| `pnpm test` | Unit dan e2e test (tidak membutuhkan database) |
| `pnpm db:up` / `pnpm db:down` | Menyalakan atau menghentikan container PostgreSQL |
| `pnpm db:generate` | Membuat migrasi dari schema Drizzle (khusus API) |
| `pnpm db:migrate` | Menjalankan migrasi (khusus API) |
| `pnpm db:studio` | Drizzle Studio (khusus API) |
| `pnpm db:seed` | Factory dan master checklist |
| `pnpm db:import-users "<file.xlsx>"` | Import user (lihat `docs/DATABASE.md`) |
| `pnpm db:reset-password <NIK>` | Password sementara baru untuk satu user |
| `pnpm db:seed:dev` | Akun uji khusus development |

## Mengubah port

| Yang diubah | Variable | Ikut disesuaikan |
| --- | --- | --- |
| Web | `WEB_PORT` di `apps/web/.env` | `WEB_ORIGIN` di `apps/api/.env` |
| API | `PORT` di `apps/api/.env` | `VITE_API_BASE_URL` di `apps/web/.env` |
| PostgreSQL | `DB_PORT` di `.env` | `DATABASE_URL` di `apps/api/.env` |
| Nginx | `NGINX_PORT` di `.env` | `PUBLIC_ORIGIN` di `.env` |

## Menjalankan seperti production

Web dan API memakai build artifact di belakang Nginx (default http://localhost:8088).
Swagger mati dan cookie `Secure` aktif; untuk uji lokal lewat HTTP set
`COOKIE_SECURE=false` di `.env`.

```powershell
docker compose --profile app build
```

```powershell
docker compose --profile app run --rm api node dist/database/migrate.js
```

```powershell
docker compose --profile app run --rm api node dist/database/seed.js
```

```powershell
docker compose --profile app run --rm -v "D:\DATA USER QDMS.xlsx:/tmp/users.xlsx:ro" api node dist/database/import-users.js /tmp/users.xlsx
```

```powershell
docker compose --profile app up -d
```

Menghentikan semuanya (database dan foto defect tetap tersimpan di volume):

```powershell
docker compose --profile app down
```

## Secret

`pnpm setup:env` sudah membuat secret acak. Untuk membuatnya manual:

```bash
openssl rand -base64 48
```

File `.env` tidak masuk Git. Jangan memakai secret production di development.

## Struktur

```text
apps/web          Vite + React PWA
apps/api          NestJS, satu-satunya yang mengakses database
packages/shared   Tipe, enum, konstanta bersama
packages/validation  Schema Zod bersama
packages/config   Konfigurasi ESLint dan TypeScript
infrastructure    Dockerfile, Nginx, script
docs              PRD, arsitektur, database, API, desain
```
