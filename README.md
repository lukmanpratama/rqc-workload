# RQC Checklist & MD Calibration System

Aplikasi web (mobile-first PWA & desktop dashboard) untuk mencatat, memonitor, dan mengelola aktivitas **RQC Daily Checklist**, **Metal Detector (MD) Calibration**, **Dashboard OK / Not OK**, serta **Admin Dashboard CRUD** dalam satu monorepo.

---

## Fitur Utama

### 1. RQC Daily Checklist (`/workload`)
- Login berbasis **NIK & password** dengan sesi cookie `HttpOnly` dan proteksi CSRF.
- Pemilihan assignment **Factory & Cell** harian (bisa menambah lebih dari satu Cell dalam satu hari).
- Pemilihan **Model / PO** produksi pada setiap Cell.
- Checklist per blok jam dengan status `OK`, `NOT OK`, `NA`, serta sub-point.
- Input **Remarks** dan **Upload Foto** untuk temuan `NOT OK` (kompresi gambar otomatis di browser).
- Validasi **Defect Finding** (nama defect + qty) dan kirim checklist per Cell.

### 2. MD Calibration (`/md-calibration`)
- **Scan QR Code** (kamera browser via `@zxing/browser`) atau input serial number / barcode mesin.
- Jadwal kalibrasi harian 10 slot (`07:00–17:00`) dengan **5 poin wajib**:
  - `ACRYLIC` (`PASS` / `FAIL`)
  - `FERROUS` (`PASS` / `FAIL`)
  - `FERROUS & ACRYLIC` (`PASS` / `FAIL`)
  - `NON FERROUS` (`PASS` / `FAIL`)
  - `CONDITIONAL MACHINE` (`OK` / `NOT OK`)
- **Auto-save draft**: setiap klik tombol poin dan `Remarks` langsung tersimpan ke database tanpa tombol *Simpan checklist*.
- **Status otomatis**:
  - `Belum dimulai` → belum ada poin diisi.
  - `In Progress` → minimal 1 poin sudah diklik.
  - `Completed` → seluruh 5 poin terisi (dan `Remarks` diisi jika `Conditional Machine` = `NOT OK`).
- **Progress Ring animasi** per jam dan akumulasi total poin harian pada tab mesin (`X / 50 point`).
- **Tab mesin ringkas**: menampilkan `Factory · Area · Cell` dengan tombol `+ Scan Mesin` dan `Hapus Mesin` terpisah di bawah tab agar mudah dioperasikan di mobile.
- **Persistensi data**: saat aplikasi ditutup dan dibuka kembali, daftar mesin yang sudah di-scan beserta progres kalibrasinya tetap tersimpan dari server.

### 3. History (`/history`)
- Pemilih jenis report: **RQC Checklist** dan **MD Calibration**.
- Filter berdasarkan rentang tanggal (`Dari tanggal` – `Sampai tanggal`) dan status.
- **Alur bertingkat (per report → per Cell / mesin)**:
  - **RQC Checklist**: tampil ringkasan per tanggal terlebih dahulu; klik baris report untuk menampilkan daftar per **Cell** (`Factory · Cell`), lalu klik Cell untuk membuka detail checklist.
  - **MD Calibration**: tampil ringkasan per tanggal; klik untuk melihat daftar per **Mesin**, lalu klik mesin untuk melihat rincian hasil per jam.

### 4. Dashboard OK / Not OK (`/dashboard`)
- Filter multi-dimensi: rentang tanggal (default **hari ini**), **Factory**, **Cell**, **Area**, **Nama RQC**, dan hasil (`OK` / `NOT OK`).
- **Kartu KPI OK & NOT OK**: persentase tetap stabil (tidak berubah menjadi `0%` / `100%`) saat salah satu kartu diklik untuk melihat detail.
- **Top Factory**: chart batang vertikal menampilkan persentase **OK** (hijau) & **NOT OK** (merah) per Factory dengan scroll horizontal di dalam card dan **tooltip mengikuti posisi kursor**.
- **Top Area NOT OK per Factory**: chart batang vertikal yang dikelompokkan per Factory, menampilkan persentase `NOT OK` tiap Area dengan legenda warna, sumbu Y persentase, scroll horizontal, dan tooltip kursor. Klik batang otomatis memfilter **Factory + Area + NOT OK** pada **Detail Checklist**.
- **Top Defect**: menghitung **Defect Rate** dengan rumus:
  ```text
  Defect Rate (%) = (Qty Defect / Qty Checking Validasi) × 100
  Qty Checking Validasi = Jumlah point VALIDATION × 10 pcs/prs
  ```
  Ditampilkan **2 digit di belakang koma** (mis. `0.28%`). Mengklik salah satu defect langsung membuka **Detail Checklist** berisi daftar temuan, qty, nama RQC, dan foto di bawahnya.

### 5. Admin Dashboard CRUD (`/admin`)
- **Master Data**:
  - **Master PO** (CRUD + Import/Export CSV)
  - **Master Defect** (CRUD + Import/Export CSV)
  - **Master Point SOP** (CRUD + Export CSV)
  - **Master User** (CRUD, aktif/nonaktif akun, reset password)
  - **Mesin Metal Detector** (CRUD + Import workbook `.xlsx` + generate QR Code)
- **Report**:
  - **Data Checklist** (filter kolom, lihat/edit item, buka kembali Cell yang terkirim, hapus massal, export CSV)
  - **MD Calibration** (`/admin/md-calibrations`):
    - **1 baris per sesi kalibrasi** (per tanggal, mesin, dan RQC) beserta ringkasan `PASS`/`FAIL`/`OK`/`NOT OK` dan jumlah jam selesai (`X / 10 jam`).
    - **Waktu Scan QR** tercatat otomatis saat RQC melakukan scan QR code.
    - Modal **Lihat** menampilkan detail lengkap per jam (`07:00–17:00`), `Remarks`, dan foto checklist.
    - **CRUD penuh**: `+ Tambah` sesi/slot awal, `Ubah` hasil per jam, `Hapus` sesi (atau hapus massal via checkbox), dan **Ekspor CSV**.

---

## Demo & Contoh Tampilan Aplikasi

> [!NOTE]
> Tangkapan layar di bawah diambil langsung dari tampilan aplikasi (mobile & desktop). Beberapa gambar merepresentasikan contoh data pengujian/training.

### Dashboard OK / Not OK — Kartu KPI
Ringkasan persentase **OK** dan **NOT OK** yang dapat diklik untuk memfilter detail checklist.

![Dashboard KPI Summary](docs/screenshots/dashboard-kpi-summary.png)

### Dashboard OK / Not OK — Top Factory & Top Area NOT OK per Factory
Visualisasi chart batang vertikal dengan scroll horizontal dan tooltip dinamis di samping kursor mouse.

![Dashboard Charts](docs/screenshots/dashboard-charts.png)

### Dashboard OK / Not OK — Detail Defect & Temuan Foto
Klik baris pada **Top Defect** untuk langsung menampilkan detail checklist, qty defect, nama RQC, serta lampiran foto.

![Dashboard Defect Detail](docs/screenshots/dashboard-defect-detail.png)

### MD Calibration (Mobile)
Daftar jadwal kalibrasi per jam dengan **progress ring**, badge status, dan input 5 poin kalibrasi.

<img src="docs/screenshots/md-calibration-mobile.jpg" alt="MD Calibration Mobile" width="320" />

### History (Mobile)
Ringkasan riwayat per tanggal yang dapat diklik untuk membuka rincian per Cell / mesin.

<img src="docs/screenshots/history-mobile.jpg" alt="History Mobile" width="320" />

### Admin Dashboard — Report MD Calibration
Tampilan tabel report kalibrasi Metal Detector pada Admin Dashboard beserta ringkasan status, aksi CRUD, dan export CSV.

![Admin MD Calibration Report](docs/screenshots/admin-md-calibration.png)

---

## Panduan Demo Cepat (Alur Uji)

1. **Siapkan environment & data awal** (lihat bagian [Menjalankan pertama kali](#menjalankan-pertama-kali)).
2. Jalankan `pnpm db:seed:dev` untuk membuat akun uji khusus development *(periksa script seed di `apps/api/src/database/` untuk kredensial akun dev yang dibuat)*.
3. **Alur RQC (Mobile / `http://localhost:5173` atau `http://localhost:3000`)**:
   - Login menggunakan akun role `RQC`.
   - Buka **RQC Checklist** → pilih Factory & Cell → isi beberapa poin `OK` / `NOT OK` (beserta foto & defect finding pada poin validasi) → kirim Cell.
   - Buka **MD Calibration** → scan QR code atau ketik serial number mesin → buka jadwal jam → klik poin `PASS`/`FAIL`/`OK`/`NOT OK` (data tersimpan otomatis & progress ring teranimasi) → tutup dan buka ulang aplikasi untuk melihat data tetap tersimpan.
   - Buka **History** → pilih tab **RQC Checklist** atau **MD Calibration** → klik baris tanggal untuk membuka riwayat per Cell / mesin.
4. **Alur Monitoring (`http://localhost:5173/dashboard`)**:
   - Amati kartu **OK / NOT OK**, **Top Factory**, **Top Area NOT OK per Factory**, dan **Top Defect**.
   - Arahkan mouse ke batang chart untuk melihat tooltip di samping kursor.
   - Klik batang Area pada Factory tertentu untuk memfilter **Factory + Area + NOT OK**.
   - Klik baris **Top Defect** untuk otomatis menampilkan detail defect dan fotonya di bawah.
5. **Alur Admin (`http://localhost:5173/admin`)**:
   - Login menggunakan akun role `ADMIN` (atau buat melalui `pnpm db:create-admin`).
   - Buka **Master Data → Mesin Metal Detector** untuk impor `.xlsx` atau tambah mesin manual beserta QR Code.
   - Buka **Report → MD Calibration** untuk melihat ringkasan per tanggal/mesin, klik **Lihat** untuk detail per jam, klik **Ubah** untuk edit per jam, atau **Ekspor CSV**.

---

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
pnpm setup:env
pnpm db:up
pnpm db:migrate
pnpm db:seed
```

Import data user dari Excel (opsional sesuai file organisasi):

```powershell
pnpm db:import-users "D:\DATA USER QDMS.xlsx"
```

Atau buat akun uji development / akun admin:

```powershell
pnpm db:seed:dev
pnpm db:create-admin
```

Jalankan semua aplikasi dalam mode development:

```powershell
pnpm dev
```

`pnpm setup:env` membuat `.env`, `apps/api/.env`, dan `apps/web/.env` dengan password database dan session secret acak. File yang sudah ada tidak diubah.
Untuk akses Next.js lokal, pastikan `WEB_ORIGIN` di `apps/api/.env` mencakup `http://localhost:3000`.

### Daftar Layanan & Port Default

| Layanan | Alamat |
| --- | --- |
| Web (Vite + React PWA) | http://localhost:5173 |
| Web Next.js preview | http://localhost:3000 |
| API (NestJS REST) | http://localhost:3001/api/v1 |
| Health check | http://localhost:3001/api/v1/health |
| Swagger (non-production) | http://localhost:3001/api/docs |
| PostgreSQL | 127.0.0.1:5432, database `rqc_workload_db` |

---

## Perintah Penting

| Perintah | Fungsi |
| --- | --- |
| `pnpm dev` | Menjalankan API, Vite web, Next.js preview, dan shared packages |
| `pnpm dev:next` | Menjalankan Next.js preview saja (API harus sudah berjalan) |
| `pnpm build` | Build semua package dan aplikasi |
| `pnpm lint` | Menjalankan ESLint di seluruh workspace |
| `pnpm typecheck` | Pemeriksaan TypeScript strict |
| `pnpm test` | Unit dan API e2e test (tidak membutuhkan database aktif) |
| `pnpm test:e2e` | Pengujian browser end-to-end dengan Playwright |
| `pnpm db:up` / `pnpm db:down` | Menyalakan atau menghentikan container PostgreSQL |
| `pnpm db:generate` | Membuat migrasi baru dari schema Drizzle (`apps/api`) |
| `pnpm db:migrate` | Menjalankan migrasi database |
| `pnpm db:studio` | Membuka Drizzle Studio |
| `pnpm db:seed` | Mengisi master Factory dan template checklist |
| `pnpm db:seed:dev` | Membuat akun uji khusus development |
| `pnpm db:create-admin` | Membuat akun Admin |
| `pnpm db:import-users "<file.xlsx>"` | Import user dari Excel (lihat [docs/DATABASE.md](docs/DATABASE.md)) |
| `pnpm db:import-po "<file.csv>"` | Import master PO dari CSV |
| `pnpm db:import-defects "<file.csv>"` | Import master defect dari CSV |

---

## Mengubah Port

| Komponen | Variable | Ikut disesuaikan |
| --- | --- | --- |
| Web (Vite) | `WEB_PORT` di `apps/web/.env` | `WEB_ORIGIN` di `apps/api/.env` |
| Web (Next.js) | `PORT` pada perintah Next | `WEB_ORIGIN` di `apps/api/.env` |
| API | `PORT` di `apps/api/.env` | `VITE_API_BASE_URL` di `apps/web/.env` |
| PostgreSQL | `DB_PORT` di `.env` | `DATABASE_URL` di `apps/api/.env` |
| Nginx | `NGINX_PORT` di `.env` | `PUBLIC_ORIGIN` di `.env` |

---

## Menjalankan Seperti Production (Docker)

Web dan API memakai build artifact di belakang Nginx (default `http://localhost:8088`). Swagger mati dan cookie `Secure` aktif; untuk uji lokal lewat HTTP set `COOKIE_SECURE=false` di `.env`.

```powershell
docker compose --profile app build
docker compose --profile app run --rm api node dist/database/migrate.js
docker compose --profile app run --rm api node dist/database/seed.js
docker compose --profile app run --rm -v "D:\DATA USER QDMS.xlsx:/tmp/users.xlsx:ro" api node dist/database/import-users.js /tmp/users.xlsx
docker compose --profile app up -d
```

Untuk menguji versi **Next.js** dengan profile terpisah (tersedia di `http://localhost:3000`):

```powershell
docker compose --profile next up -d --build
```

Untuk membandingkan Vite dan Next.js bersamaan:

```powershell
docker compose --profile app --profile next up -d --build
```

Menghentikan semua container (data PostgreSQL dan foto upload tetap tersimpan di volume):

```powershell
docker compose --profile app down
```

---

## Keamanan & Secret

- `pnpm setup:env` otomatis membuat `DB_PASSWORD` dan `SESSION_SECRET` acak.
- Untuk membuat secret manual:
  ```bash
  openssl rand -base64 48
  ```
- File `.env` tidak boleh di-commit ke Git. Gunakan secret terpisah untuk development dan production.

---

## Struktur Monorepo

```text
apps/
  web/                Vite + React PWA (UI RQC, Dashboard, Admin)
  web-next/           Next.js App Router (preview & migrasi bertahap)
  api/                NestJS REST API + Drizzle ORM (akses database tunggal)
packages/
  shared/             Tipe DTO, enum, dan konstanta bersama
  validation/         Schema Zod bersama (request & form validation)
  config/             Konfigurasi ESLint dan TypeScript bersama
infrastructure/       Dockerfile, konfigurasi Nginx, dan script setup
e2e/                  Pengujian end-to-end Playwright
docs/                 Dokumentasi lengkap & screenshot
  screenshots/        Gambar tampilan aplikasi untuk README
  PRD.md              Product Requirements Document
  ARCHITECTURE.md     Arsitektur sistem
  DATABASE.md         Skema & panduan database
  API.md              Referensi endpoint API
  DESIGN.md           Panduan desain UI
```

## Dokumentasi Lanjutan

- [PRD](docs/PRD.md)
- [Arsitektur Sistem](docs/ARCHITECTURE.md)
- [Database & Import Data](docs/DATABASE.md)
- [Referensi API](docs/API.md)
- [Panduan Desain](docs/DESIGN.md)
