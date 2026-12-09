import { Logger, type Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import type { Env } from '../config/env.validation.js';
import * as schema from './schema/index.js';

export const PG_POOL = Symbol('PG_POOL');
export const DRIZZLE = Symbol('DRIZZLE');

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
/** Koneksi biasa atau transaksi yang sedang berjalan. */
export type DbExecutor = Database | Transaction;

export const databaseProviders: Provider[] = [
  {
    provide: PG_POOL,
    inject: [ConfigService],
    useFactory: (config: ConfigService<Env, true>): pg.Pool => {
      const pool = new pg.Pool({
        connectionString: config.get('DATABASE_URL', { infer: true }),
        connectionTimeoutMillis: 3_000,
      });
      // Tanpa listener ini, koneksi idle yang terputus mematikan proses.
      pool.on('error', (error) => new Logger('Database').error(error.message));
      return pool;
    },
  },
  {
    provide: DRIZZLE,
    inject: [PG_POOL],
    useFactory: (pool: pg.Pool): Database => drizzle(pool, { schema }),
  },
];
