// Menjalankan migrasi. Sengaja tanpa import lokal agar bisa dijalankan
// langsung oleh Node (development) maupun dari dist/ (production).
import { fileURLToPath } from 'node:url';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('DATABASE_URL wajib diisi untuk menjalankan migrasi.');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5_000 });

try {
  await migrate(drizzle(pool), {
    migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
  });
  console.log('Migrasi selesai.');
} catch (error) {
  console.error('Migrasi gagal:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
