// Koneksi untuk script CLI (seed dan import), di luar container NestJS.
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import * as schema from '../schema/index.js';

export function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL wajib diisi.');

  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5_000 });
  return { pool, db: drizzle(pool, { schema }) };
}
