import { describe, expect, it } from 'vitest';

import { validateEnv } from './env.validation.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  WEB_ORIGIN: 'http://localhost:5173',
  SESSION_SECRET: 'a'.repeat(48),
};

describe('validateEnv', () => {
  it('mengisi nilai default yang aman', () => {
    const env = validateEnv(valid);

    expect(env.PORT).toBe(3001);
    expect(env.API_PREFIX).toBe('api/v1');
    expect(env.SWAGGER_ENABLED).toBeUndefined();
  });

  it.each(['DATABASE_URL', 'WEB_ORIGIN', 'SESSION_SECRET'])('gagal tanpa %s', (key) => {
    expect(() => validateEnv({ ...valid, [key]: undefined })).toThrow(key);
  });

  it('menolak placeholder session secret', () => {
    expect(() => validateEnv({ ...valid, SESSION_SECRET: 'GENERATE_A_RANDOM_SECRET' })).toThrow(
      'SESSION_SECRET',
    );
  });

  it('menolak wildcard origin', () => {
    expect(() => validateEnv({ ...valid, WEB_ORIGIN: '*' })).toThrow('WEB_ORIGIN');
  });

  it('menerima beberapa origin', () => {
    const env = validateEnv({
      ...valid,
      WEB_ORIGIN: 'http://localhost:5173, https://qms.example.test',
    });

    expect(env.WEB_ORIGIN).toEqual(['http://localhost:5173', 'https://qms.example.test']);
  });
});
