# PRD & TECHNICAL SPECIFICATION
# RQC WORKLOAD CHECKLIST SYSTEM
## Vite + React + NestJS + PostgreSQL

**Document Type:** Product Requirements & Technical Design Specification  
**Project:** RQC Workload Checklist System  
**Architecture:** Modular Monolith  
**Repository:** Turborepo Monorepo  
**Frontend:** Vite + React + TypeScript  
**Backend:** NestJS + TypeScript  
**Database:** PostgreSQL + Drizzle ORM  
**UI Standard:** Anti-Slop Design Principles  
**Status:** Development Specification

---

# 1. PROJECT OVERVIEW

## 1.1 Project Objective

Membangun RQC Workload Checklist System sebagai aplikasi digital untuk mencatat, memonitor, dan mengevaluasi aktivitas RQC berdasarkan Cell yang menjadi tanggung jawab masing-masing RQC.

Sistem dirancang agar dapat dikembangkan menjadi platform Quality Management System yang mendukung berbagai jenis laporan Quality Department.

## 1.2 Core Requirements

1. RQC harus login menggunakan NIK dan password.
2. RQC hanya dapat mengakses workload miliknya.
3. Satu RQC dapat memiliki beberapa Cell.
4. Satu RQC mengisi satu Daily Checklist per tanggal.
5. Semua Cell yang ditugaskan ditampilkan dalam satu Daily Checklist.
6. Setiap Cell mempunyai informasi produksi masing-masing.
7. Setiap aktivitas mempunyai status OK, NOT OK, atau NA.
8. Setiap aktivitas mempunyai kolom Remarks.
9. Defect dan foto hanya tersedia untuk aktivitas bertipe VALIDATION.
10. Daily Checklist dikirim satu kali setelah seluruh bagian Cell selesai diisi.
11. Admin mengelola master data, jadwal, assignment, dan laporan.
12. Sistem harus mendukung pengembangan modul report lainnya tanpa mengubah fondasi aplikasi.

---

# 2. TECHNOLOGY STACK

| Layer | Technology |
|---|---|
| Monorepo | Turborepo |
| Package Manager | pnpm |
| Frontend | Vite |
| UI Framework | React |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Component UI | shadcn/ui |
| Form | React Hook Form |
| Validation | Zod |
| API Client | TanStack Query |
| Routing | React Router |
| Backend | NestJS |
| API Standard | REST API |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Authentication | Session-based authentication |
| API Documentation | Swagger / OpenAPI |
| Chart | Apache ECharts |
| PWA | Vite PWA Plugin |
| Offline Storage | IndexedDB, subject to offline approval |
| File Storage | Local storage initially |
| Container | Docker |
| Reverse Proxy | Nginx |

## 2.1 Architecture Decision

Gunakan Modular Monolith.

Frontend dan backend merupakan dua aplikasi terpisah dalam satu repository.

Backend menggunakan satu NestJS application dengan modul domain yang terpisah.

Jangan membangun microservices pada tahap awal.

---

# 3. PROJECT DIRECTORY STRUCTURE

Buat project menggunakan Turborepo monorepo.

```text
rqc-workload-system/
│
├── apps/
│   │
│   ├── web/
│   │   ├── public/
│   │   │   ├── icons/
│   │   │   ├── favicon.ico
│   │   │   └── manifest.webmanifest
│   │   │
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── providers/
│   │   │   │   ├── router/
│   │   │   │   └── layouts/
│   │   │   │
│   │   │   ├── components/
│   │   │   │   ├── ui/
│   │   │   │   ├── forms/
│   │   │   │   ├── tables/
│   │   │   │   └── feedback/
│   │   │   │
│   │   │   ├── features/
│   │   │   │   ├── auth/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── workload/
│   │   │   │   ├── history/
│   │   │   │   ├── reports/
│   │   │   │   └── admin/
│   │   │   │
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   │   ├── api-client.ts
│   │   │   │   ├── auth.ts
│   │   │   │   └── utils.ts
│   │   │   │
│   │   │   ├── styles/
│   │   │   ├── types/
│   │   │   ├── main.tsx
│   │   │   └── vite-env.d.ts
│   │   │
│   │   ├── .env.example
│   │   ├── index.html
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── vite.config.ts
│   │
│   └── api/
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   │
│       │   ├── config/
│       │   │   ├── configuration.ts
│       │   │   └── env.validation.ts
│       │   │
│       │   ├── database/
│       │   │   ├── database.module.ts
│       │   │   ├── database.provider.ts
│       │   │   └── schema/
│       │   │
│       │   ├── common/
│       │   │   ├── decorators/
│       │   │   ├── guards/
│       │   │   ├── filters/
│       │   │   ├── interceptors/
│       │   │   ├── pipes/
│       │   │   └── constants/
│       │   │
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── roles/
│       │   │   ├── factories/
│       │   │   ├── cells/
│       │   │   ├── assignments/
│       │   │   ├── production-orders/
│       │   │   ├── activities/
│       │   │   ├── activity-schedules/
│       │   │   ├── workload/
│       │   │   ├── validation-findings/
│       │   │   ├── defect-master/
│       │   │   ├── file-storage/
│       │   │   ├── reports/
│       │   │   ├── dashboard/
│       │   │   └── audit-logs/
│       │   │
│       │   └── health/
│       │
│       ├── drizzle/
│       ├── test/
│       ├── .env.example
│       ├── drizzle.config.ts
│       ├── nest-cli.json
│       ├── package.json
│       └── tsconfig.json
│
├── packages/
│   ├── shared/
│   │   ├── src/
│   │   │   ├── types/
│   │   │   ├── constants/
│   │   │   └── enums/
│   │   └── package.json
│   │
│   ├── validation/
│   │   ├── src/
│   │   └── package.json
│   │
│   ├── database/
│   │   ├── src/
│   │   └── package.json
│   │
│   └── config/
│       ├── eslint/
│       ├── typescript/
│       └── package.json
│
├── infrastructure/
│   ├── docker/
│   ├── nginx/
│   └── scripts/
│
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── API.md
│   └── DESIGN.md
│
├── .env.example
├── .gitignore
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

## 3.1 Folder Responsibilities

### apps/web

Semua UI dan interaksi pengguna.

Tidak boleh berisi business logic utama, query database langsung, atau akses database.

Seluruh data diperoleh melalui REST API.

### apps/api

Menangani:

- Authentication.
- Authorization.
- Business logic.
- Data validation.
- Database transactions.
- File upload.
- Report processing.
- Audit logging.

### packages/shared

Berisi tipe data, enum, dan konstanta yang digunakan bersama frontend dan backend.

Jangan menyimpan secret atau konfigurasi sensitif di package ini.

### packages/validation

Schema Zod yang dapat digunakan oleh frontend dan backend.

### packages/database

Konfigurasi Drizzle, database schema, dan migrasi bersama jika struktur repository memang memerlukan package database terpisah.

Hindari duplikasi schema antara package dan apps/api.

---

# 4. ENVIRONMENT CONFIGURATION

## 4.1 Environment Strategy

Sediakan environment terpisah:

- Development
- Test
- Production

Jangan menggunakan satu file environment untuk seluruh deployment.

File `.env` tidak boleh masuk Git.

Commit hanya `.env.example`.

## 4.2 Root .env.example

```env
# ===================================
# PROJECT
# ===================================

NODE_ENV=development
APP_NAME=RQC Workload System
APP_TIMEZONE=Asia/Jakarta

# ===================================
# DATABASE
# ===================================

DB_HOST=localhost
DB_PORT=5432
DB_NAME=rqc_workload_db
DB_USER=postgres
DB_PASSWORD=CHANGE_ME
DATABASE_URL=postgresql://postgres:CHANGE_ME@localhost:5432/rqc_workload_db

# ===================================
# FRONTEND
# ===================================

WEB_PORT=5173
WEB_URL=http://localhost:5173

# ===================================
# BACKEND
# ===================================

API_PORT=3001
API_URL=http://localhost:3001
API_PREFIX=api/v1

# ===================================
# SECURITY
# ===================================

SESSION_SECRET=GENERATE_A_RANDOM_SECRET
SESSION_NAME=rqc_session
SESSION_MAX_AGE=28800000

# ===================================
# FILE STORAGE
# ===================================

STORAGE_DRIVER=local
STORAGE_LOCAL_PATH=storage/uploads
MAX_FILE_SIZE_MB=10

# ===================================
# LOGGING
# ===================================

LOG_LEVEL=debug
```

Root environment digunakan untuk konfigurasi tooling dan container jika diperlukan.

Jangan otomatis memuat seluruh root `.env` ke frontend.

## 4.3 Backend Environment

File: `apps/api/.env.example`

```env
NODE_ENV=development

PORT=3001
API_PREFIX=api/v1

DATABASE_URL=postgresql://postgres:CHANGE_ME@localhost:5432/rqc_workload_db

WEB_ORIGIN=http://localhost:5173

SESSION_SECRET=GENERATE_A_RANDOM_SECRET
SESSION_NAME=rqc_session
SESSION_MAX_AGE=28800000

COOKIE_SECURE=false
COOKIE_SAME_SITE=lax
COOKIE_DOMAIN=

APP_TIMEZONE=Asia/Jakarta

STORAGE_DRIVER=local
STORAGE_LOCAL_PATH=storage/uploads
MAX_FILE_SIZE_MB=10

LOG_LEVEL=debug
```

Backend wajib memvalidasi environment saat startup.

Jika konfigurasi wajib tidak tersedia, aplikasi harus gagal startup dengan pesan error yang jelas.

Jangan menggunakan fallback secret yang lemah.

## 4.4 Frontend Environment

File: `apps/web/.env.example`

```env
VITE_APP_NAME=RQC Workload System
VITE_API_BASE_URL=http://localhost:3001/api/v1
VITE_APP_ENV=development
```

Aturan:

1. Semua variable frontend harus menggunakan prefix `VITE_`.
2. Jangan memasukkan database password ke frontend.
3. Jangan memasukkan session secret ke frontend.
4. Jangan memasukkan API secret ke frontend.
5. Jangan menggunakan `process.env` pada aplikasi Vite.
6. Gunakan `import.meta.env`.

Contoh:

```typescript
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
```

Semua variable dengan prefix `VITE_` dianggap dapat dilihat pengguna melalui browser.

---

# 5. API CONFIGURATION

## 5.1 API Architecture

Backend menggunakan REST API dengan prefix:

```text
/api/v1
```

Development API:

```text
http://localhost:3001/api/v1
```

Contoh endpoint:

```text
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/auth/me

GET    /api/v1/workload/today
GET    /api/v1/workload/history
POST   /api/v1/workload/daily
GET    /api/v1/workload/daily/:id

GET    /api/v1/factories
GET    /api/v1/cells
GET    /api/v1/assignments/me

GET    /api/v1/admin/users
GET    /api/v1/admin/activities
GET    /api/v1/admin/activity-schedules
GET    /api/v1/admin/reports/workload
```

## 5.2 API Response Standard

Gunakan format response konsisten.

Success:

```json
{
  "success": true,
  "message": "Data berhasil diambil",
  "data": {},
  "meta": null
}
```

Error:

```json
{
  "success": false,
  "message": "Validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": []
  }
}
```

Gunakan HTTP status code sesuai kondisi:

| Status | Usage |
|---|---|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthenticated |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict |
| 422 | Business validation error |
| 500 | Internal Server Error |

Gunakan pagination untuk daftar data.

Contoh:

```text
GET /api/v1/admin/users?page=1&limit=20&search=lukman
```

Meta response:

```json
{
  "page": 1,
  "limit": 20,
  "total": 100,
  "totalPages": 5
}
```

## 5.3 CORS Configuration

Backend harus mengizinkan origin frontend yang terdaftar.

Development:

```text
http://localhost:5173
```

Production menggunakan domain frontend yang ditentukan saat deployment.

Jangan menggunakan wildcard origin `*` ketika menggunakan cookie credentials.

Contoh `main.ts`:

```typescript
app.enableCors({
  origin: process.env.WEB_ORIGIN,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
});
```

Pastikan origin divalidasi dan dapat menerima daftar origin yang diizinkan ketika deployment membutuhkan lebih dari satu domain.

## 5.4 Global API Prefix

```typescript
app.setGlobalPrefix('api/v1');
```

Swagger:

```text
/api/docs
```

Swagger hanya diaktifkan sesuai kebijakan environment dan keamanan deployment.

---

# 6. FRONTEND API CLIENT

Gunakan satu API client terpusat.

File:

```text
apps/web/src/lib/api-client.ts
```

Contoh implementasi:

```typescript
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(
    `${API_BASE_URL}${endpoint}`,
    {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    },
  );

  if (!response.ok) {
    const error = await response.json().catch(() => null);

    throw new Error(
      error?.message || 'Terjadi kesalahan pada server',
    );
  }

  return response.json();
}
```

Implementasikan penanganan:

- Unauthorized.
- Forbidden.
- Network error.
- API timeout.
- Server error.
- Validation error.

Gunakan TanStack Query untuk caching, loading state, invalidation, dan refetch.

Jangan membuat `fetch()` berulang dengan konfigurasi berbeda di setiap halaman.

Untuk upload foto, gunakan `FormData`. Jangan menetapkan `Content-Type` secara manual karena browser harus mengatur multipart boundary.

---

# 7. AUTHENTICATION & AUTHORIZATION

## 7.1 Authentication

Login menggunakan:

- NIK
- Password

Gunakan session-based authentication dengan cookie HttpOnly.

Cookie configuration:

Development:
- HttpOnly: true
- Secure: false untuk localhost HTTP
- SameSite: Lax

Production:
- HttpOnly: true
- Secure: true
- SameSite sesuai kebutuhan deployment

Session secret wajib dibuat menggunakan random cryptographic secret.

Password disimpan dalam bentuk hash menggunakan Argon2id atau bcrypt dengan konfigurasi yang aman.

Jangan menyimpan password dalam plain text.

## 7.2 Session Storage

Untuk production gunakan session store berbasis database atau Redis.

Jangan mengandalkan in-memory session store untuk production.

## 7.3 Role

Role awal:

```text
ADMIN
RQC
```

Admin:
- Mengelola user.
- Mengelola Factory.
- Mengelola Cell.
- Mengelola RQC Assignment.
- Mengelola Activity.
- Mengelola Activity Schedule.
- Mengelola Defect Master.
- Melihat semua checklist.
- Melihat report.

RQC:
- Melihat workload miliknya.
- Melihat Cell yang ditugaskan.
- Mengisi Daily Checklist.
- Melihat history miliknya.
- Mengisi defect pada Validation Result.
- Mengunggah foto defect pada Validation Result.

Backend wajib melakukan authorization. Menyembunyikan menu di frontend tidak dianggap sebagai pengamanan.

---

# 8. DATABASE CONFIGURATION

## 8.1 Database

Database:

```text
rqc_workload_db
```

Engine:

```text
PostgreSQL
```

ORM:

```text
Drizzle ORM
```

Environment:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/rqc_workload_db
```

## 8.2 Database Modules

Tabel utama:

```text
users
roles
factories
cells
rqc_assignments
production_orders
activities
activity_schedules
daily_checklists
daily_cell_checks
checklist_items
defect_categories
defects
validation_findings
defect_photos
audit_logs
```

## 8.3 Important Constraints

1. `daily_checklists` unique berdasarkan `user_id + checklist_date`.
2. `daily_cell_checks` unique berdasarkan `daily_checklist_id + cell_id`.
3. `checklist_items` unique berdasarkan `daily_cell_check_id + activity_schedule_id`.
4. Satu RQC dapat memiliki beberapa Cell.
5. Satu Daily Checklist dapat memiliki beberapa Daily Cell Check.
6. Satu Activity dapat memiliki beberapa Activity Schedule.
7. Aktivitas yang sama pada jam berbeda harus memiliki `activity_schedule_id` berbeda.
8. Defect hanya dapat diinput pada aktivitas bertipe VALIDATION.
9. Production metadata harus tersimpan pada masing-masing Cell section.
10. Data historis harus tetap dapat ditelusuri walaupun master data berubah.

## 8.4 Database Migration

Gunakan Drizzle migration.

Perintah standar:

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:studio
```

Jangan melakukan perubahan struktur production database secara manual tanpa migration.

---

# 9. RQC WORKLOAD BUSINESS LOGIC

## 9.1 Daily Checklist

Satu RQC hanya memiliki satu Daily Checklist per tanggal.

Contoh:

```text
RQC: 09012345
Date: 2026-12-08

Cell A
- PO
- Article
- Model
- Destination
- Activity Checklist

Cell B
- PO
- Article
- Model
- Destination
- Activity Checklist
```

Semua Cell diisi dalam satu form harian.

## 9.2 Activity Result

Setiap aktivitas mempunyai:

```text
OK
NOT_OK
NA
```

Remarks tersedia pada seluruh aktivitas.

## 9.3 Activity Type

Dua jenis aktivitas:

```text
STANDARD
VALIDATION
```

STANDARD:

- OK: Remarks.
- NOT_OK: Remarks wajib.
- NA: Remarks wajib.

VALIDATION:

- OK: Remarks.
- NOT_OK: Remarks + minimal satu Defect Finding dan foto sesuai kebijakan validasi.
- NA: Remarks wajib.

Defect form hanya muncul pada Validation Result.

Satu Validation Result dapat memiliki beberapa Defect Finding.

## 9.4 Factory Break Schedule

Factory 1 dan 2:

```text
11:00 - 12:00
```

Factory 3 dan 4:

```text
12:00 - 13:00
```

Jadwal checklist harus mengikuti Factory masing-masing.

Break tidak boleh menghasilkan aktivitas overdue.

Jangan memindahkan jadwal aktivitas dari Excel secara otomatis tanpa keputusan Admin.

---

# 10. PWA CONFIGURATION

Frontend menggunakan Vite PWA Plugin.

Fitur:

- Installable application.
- Web App Manifest.
- App icon.
- Standalone display.
- Responsive mobile layout.
- Service Worker.
- Update notification.

Offline checklist dan sinkronisasi foto merupakan fitur opsional yang membutuhkan keputusan bisnis sebelum implementasi.

Jangan menganggap offline submission telah disetujui.

Jika offline mode nantinya diaktifkan:
- Gunakan IndexedDB.
- Simpan data dengan status pending sync.
- Gunakan unique client-generated IDs.
- Hindari duplikasi saat sinkronisasi.
- Tangani konflik data.
- Jangan menyimpan kredensial sensitif di IndexedDB.

---

# 11. UI/UX DESIGN STANDARD

Gunakan prinsip Anti-Slop sebagai pedoman kualitas UI.

Target:

- Professional industrial software.
- Clean and functional.
- Mobile-first.
- High readability.
- Minimal decoration.
- Consistent spacing.
- Practical interaction.
- Fast data entry.

Hindari:

- Gradient dekoratif.
- Glassmorphism berlebihan.
- Terlalu banyak kartu.
- Ikon dekoratif yang tidak memiliki fungsi.
- Animasi yang tidak dibutuhkan.
- Dashboard generik.
- Heading dan teks pemasaran berlebihan.
- Komponen dengan jarak dan ukuran yang tidak konsisten.

## 11.1 RQC Mobile Navigation

Menu utama (3 menu):

```text
Home
History
Profile
```

Home:
- Informasi RQC.
- Tanggal kerja.
- Assignment Factory / Cell.
- Status checklist hari ini.
- Akses mulai checklist.

History:
- Riwayat checklist.
- Filter tanggal dan status.
- Detail checklist.

Profile:
- Informasi akun RQC.
- Logout.

Daily Checklist (RQC Workload) dibuka dari Home, bukan menu tersendiri. Isinya:
daftar Cell, informasi produksi, jadwal aktivitas, dan hasil OK / NOT OK / NA.

## 11.2 Admin Navigation

```text
Dashboard
Workload Monitoring
Workload Reports

Master Data
- Users
- Roles
- Factories
- Cells
- Production Orders
- Activities
- Activity Schedules
- Defect Master

Assignments
- RQC Assignments

System
- Audit Logs
- Settings
```

---

# 12. REPORTING ARCHITECTURE

Sistem harus dapat menerima report baru.

Setiap report mempunyai modul transaksi dan business logic sendiri.

Contoh:

```text
modules/
├── workload/
├── rqc-inspection/
├── tqc-inspection/
├── ctq-audit/
├── stopline/
├── metal-detector/
├── needle-change/
└── reports/
```

Gunakan shared services:

- Authentication.
- Users.
- Roles.
- Factories.
- Cells.
- Models.
- Production Orders.
- File Storage.
- Audit Logs.

Reporting layer mengambil data dari modul masing-masing.

Jangan mencampur perhitungan RQC dan TQC secara otomatis.

Setiap KPI harus memiliki definisi, sumber data, dan aturan agregasi yang jelas.

---

# 13. SECURITY REQUIREMENTS

Implementasikan:

1. Password hashing.
2. Session security.
3. RBAC.
4. CSRF protection untuk autentikasi cookie.
5. Rate limiting pada login.
6. Input validation.
7. SQL injection prevention melalui parameterized query.
8. File MIME validation.
9. File size limit.
10. Audit logging.
11. Secure HTTP headers.
12. HTTPS pada production.
13. Database backup.
14. Environment secret protection.

RQC tidak boleh dapat membaca atau mengubah data RQC lain melalui manipulasi API.

---

# 14. DOCKER CONFIGURATION

Gunakan Docker Compose untuk menjalankan:

```text
web
api
postgres
nginx
```

Redis dapat ditambahkan ketika diperlukan untuk session store atau background jobs.

Development dapat menggunakan Vite dev server dan NestJS watch mode.

Production harus menggunakan build artifact, bukan development server.

Jangan mengasumsikan port yang sudah digunakan komputer pengguna.

Gunakan environment variable untuk konfigurasi port.

Pastikan semua service mempunyai health check yang sesuai.

---

# 15. DEVELOPMENT COMMANDS

Root `package.json` harus menyediakan script berikut:

```bash
pnpm install

pnpm dev

pnpm build

pnpm lint

pnpm typecheck

pnpm test
```

Database:

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:studio
```

Jalankan web dan API secara bersamaan melalui Turborepo.

Jangan membuat script yang hanya menjalankan satu aplikasi tanpa penjelasan.

---

# 16. ENVIRONMENT FILE RULES

Buat file:

```text
.env.example
apps/web/.env.example
apps/api/.env.example
```

Aturan:

- `.env` masuk `.gitignore`.
- `.env.example` masuk Git.
- Jangan commit password.
- Jangan commit secret.
- Jangan menggunakan secret production pada development.
- Jangan expose backend secrets melalui `VITE_`.
- Validasi semua backend environment saat startup.
- Dokumentasikan cara membuat secret.
- Gunakan URL dan port yang dapat dikonfigurasi.

Generate secret:

```bash
openssl rand -base64 48
```

---

# 17. ACCEPTANCE CRITERIA

Project dianggap memenuhi fondasi awal apabila:

### Repository
- [ ] Turborepo berhasil dijalankan.
- [ ] Web dan API terpisah.
- [ ] Shared packages dapat digunakan.
- [ ] Environment terpisah.

### Frontend
- [ ] Vite berjalan.
- [ ] React dan TypeScript terkonfigurasi.
- [ ] API client terpusat.
- [ ] Routing tersedia.
- [ ] Responsive layout tersedia.
- [ ] PWA manifest tersedia.

### Backend
- [ ] NestJS berjalan.
- [ ] REST API tersedia.
- [ ] Global API prefix aktif.
- [ ] CORS terkonfigurasi.
- [ ] Environment validation aktif.
- [ ] Swagger tersedia sesuai environment.
- [ ] Error response konsisten.

### Database
- [ ] PostgreSQL berjalan.
- [ ] Drizzle ORM terhubung.
- [ ] Migration berhasil.
- [ ] Database schema terdokumentasi.

### Security
- [ ] Authentication menggunakan NIK dan password.
- [ ] Password di-hash.
- [ ] Session cookie HttpOnly.
- [ ] RBAC aktif.
- [ ] CSRF protection tersedia.
- [ ] RQC hanya dapat mengakses datanya sendiri.

### Workload
- [ ] Satu Daily Checklist per RQC per tanggal.
- [ ] Mendukung multi-Cell.
- [ ] Aktivitas dibedakan berdasarkan schedule.
- [ ] Status OK / NOT OK / NA.
- [ ] Remarks tersedia.
- [ ] Defect hanya pada Validation Result.
- [ ] Satu submit untuk seluruh Cell.

---

# 18. INSTRUCTIONS FOR CLAUDE CODE

Bertindak sebagai Senior Full-Stack Engineer dan Software Architect.

Ikuti dokumen ini sebagai spesifikasi utama.

## Development Rules

1. Jangan langsung membuat seluruh aplikasi sekaligus.
2. Bangun fondasi repository terlebih dahulu.
3. Periksa struktur project dan environment sebelum mengubah konfigurasi.
4. Jangan menghapus file pengguna yang sudah ada.
5. Jangan membuat service, port, atau environment variable fiktif yang tidak terdokumentasi.
6. Jangan memasukkan secret ke source code.
7. Jangan menggunakan data dummy sebagai data production.
8. Jangan membuat UI generik yang melanggar Design Standard.
9. Jangan membuat business logic pada frontend.
10. Semua validasi penting harus dilakukan di backend.
11. Gunakan database migration.
12. Buat dokumentasi untuk setiap modul baru.
13. Pertahankan konsistensi API contract.
14. Gunakan TypeScript strict mode.
15. Hindari `any` jika tipe yang tepat dapat dibuat.
16. Pastikan lint, typecheck, build, dan test berjalan sebelum menyatakan pekerjaan selesai.

## Implementation Sequence

### Phase 1 — Repository Foundation

- Setup pnpm.
- Setup Turborepo.
- Setup Vite React TypeScript.
- Setup NestJS.
- Setup shared packages.
- Setup environment files.
- Setup PostgreSQL.
- Setup Drizzle ORM.
- Setup Docker Compose.
- Setup API connection.

### Phase 2 — Authentication

- User schema.
- Role schema.
- Login NIK.
- Password hashing.
- Session.
- Authorization.
- Logout.
- Current user endpoint.

### Phase 3 — Master Data

- Factory.
- Cell.
- User.
- RQC Assignment.
- Activity.
- Activity Schedule.
- Production Order.

### Phase 4 — RQC Workload

- Daily Checklist.
- Multi-Cell.
- Activity Result.
- Remarks.
- Validation Finding.
- Defect Photo.
- Daily Submission.
- History.

### Phase 5 — Admin Monitoring & Reports

- Workload Monitoring.
- Workload Reports.
- Filters.
- Export.
- Audit Logs.

### Phase 6 — Quality Report Expansion

Siapkan fondasi untuk modul RQC Inspection, TQC Inspection, CTQ Audit, Stopline, dan report lainnya.

## First Task

Mulai dari Phase 1 saja.

Sebelum melakukan implementasi:

1. Periksa environment dan software yang tersedia.
2. Periksa apakah repository sudah memiliki file atau konfigurasi sebelumnya.
3. Buat implementation plan.
4. Identifikasi potensi konflik port.
5. Tampilkan struktur repository yang akan dibuat.
6. Implementasikan fondasi repository.
7. Verifikasi web dapat mengakses API.
8. Verifikasi database connection.
9. Dokumentasikan perintah menjalankan project.

Jangan lanjut ke Phase 2 sebelum Phase 1 berhasil diverifikasi.

**Final Principle:** Build a stable, maintainable Quality Management System foundation. Prioritize correct architecture, reliable data handling, practical UI, and extensibility over unnecessary complexity.
