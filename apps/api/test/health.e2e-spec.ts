import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DRIZZLE } from '../src/database/database.provider.js';

describe('API foundation', () => {
  const execute = vi.fn();
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DRIZZLE)
      .useValue({ execute })
      .compile();

    app = moduleRef.createNestApplication<INestApplication<App>>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health mengembalikan format sukses', async () => {
    execute.mockResolvedValueOnce([]);

    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(response.body).toMatchObject({
      success: true,
      message: 'Sistem sehat',
      data: { status: 'ok', database: 'up' },
      meta: null,
    });
  });

  it('mengembalikan 503 ketika database gagal', async () => {
    execute.mockRejectedValueOnce(new Error('connection refused'));

    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(503);

    expect(response.body).toEqual({
      success: false,
      message: 'Database tidak dapat dihubungi',
      error: { code: 'DATABASE_UNAVAILABLE', details: [] },
    });
  });

  it('memakai format error yang sama untuk route yang tidak ada', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/tidak-ada').expect(404);

    expect(response.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });

  it('hanya memberi header CORS pada origin terdaftar', async () => {
    execute.mockResolvedValue([]);

    const allowed = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    const rejected = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://evil.example.test');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    expect(rejected.headers['access-control-allow-origin']).toBeUndefined();
  });
});
