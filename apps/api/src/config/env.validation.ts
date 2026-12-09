import { z } from 'zod';

/** Nilai kosong di file .env diperlakukan sebagai "tidak diisi". */
const emptyAsUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema);

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const originList = z
  .string({ error: 'wajib diisi' })
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(
        z
          .string()
          .refine(
            (origin) => URL.canParse(origin) && new URL(origin).origin === origin,
            'harus berupa origin, contoh http://localhost:5173 (tanpa path atau /)',
          ),
      )
      .min(1, 'wajib diisi'),
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  API_PREFIX: z.string().min(1).default('api/v1'),
  DATABASE_URL: z
    .string({ error: 'wajib diisi' })
    .regex(/^postgres(ql)?:\/\//, 'harus diawali postgresql://')
    .refine((url) => !url.includes('CHANGE_ME'), 'masih berisi placeholder CHANGE_ME'),
  WEB_ORIGIN: originList,
  SESSION_SECRET: z
    .string({ error: 'wajib diisi' })
    .min(32, 'minimal 32 karakter (openssl rand -base64 48)')
    .refine((secret) => secret !== 'GENERATE_A_RANDOM_SECRET', 'masih berisi placeholder'),
  SESSION_NAME: z.string().min(1).default('rqc_session'),
  SESSION_MAX_AGE: z.coerce.number().int().positive().default(28_800_000),
  COOKIE_SECURE: booleanString.default(false),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: emptyAsUndefined(z.string().optional()),
  APP_TIMEZONE: z.string().min(1).default('Asia/Jakarta'),
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  STORAGE_LOCAL_PATH: z.string().min(1).default('storage/uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().default(10),
  LOG_LEVEL: z.enum(['error', 'warn', 'log', 'debug', 'verbose']).default('log'),
  SWAGGER_ENABLED: emptyAsUndefined(booleanString.optional()),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);

  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');

    throw new Error(`Konfigurasi environment tidak valid:\n${problems}`);
  }

  return result.data;
}
