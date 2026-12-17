# RQC Checklist - Next.js Preview

App Router frontend untuk migrasi bertahap dari `apps/web` (Vite). Route dan fitur
Inline Inspection menggunakan API NestJS yang sama. Vite tetap dipertahankan sampai
uji kesetaraan fitur dan persetujuan cut-over.

## Menjalankan

```bash
pnpm dev
```

Buka `http://localhost:3000`. Perintah ini menjalankan Next.js saja; jalankan API
terlebih dahulu atau gunakan `pnpm dev` dari root untuk menjalankan seluruh workspace.

Request `/api/v1` diteruskan ke `API_ORIGIN` (default `http://localhost:3001`).
Pastikan `WEB_ORIGIN` pada `apps/api/.env` mengizinkan `http://localhost:3000`.

## Validasi

```bash
pnpm --filter @rqc/web-next lint
pnpm --filter @rqc/web-next typecheck
pnpm --filter @rqc/web-next build
```
