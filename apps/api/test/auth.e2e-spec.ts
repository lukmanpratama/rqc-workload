// Penjagaan akses yang tidak membutuhkan database.
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DRIZZLE } from '../src/database/database.provider.js';

describe('Penjagaan akses', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DRIZZLE)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication<INestApplication<App>>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['/api/v1/auth/me', '/api/v1/workload/today', '/api/v1/workload/history'])(
    '%s menolak tanpa sesi',
    async (path) => {
      const response = await request(app.getHttpServer()).get(path).expect(401);

      expect(response.body).toMatchObject({ error: { code: 'UNAUTHENTICATED' } });
    },
  );

  it('menolak perubahan tanpa header CSRF', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/login').send({}).expect(403);
  });

  it('menolak perubahan dari origin yang tidak terdaftar', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Requested-With', 'rqc-web')
      .set('Origin', 'http://evil.example.test')
      .send({})
      .expect(403);
  });

  it('memvalidasi isian login', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Requested-With', 'rqc-web')
      .send({ nik: '' })
      .expect(400);

    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });
});
