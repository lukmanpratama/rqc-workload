// Aturan guard untuk pengguna yang sudah login. Sesi dipalsukan; tidak butuh database.
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '@rqc/shared';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DRIZZLE } from '../src/database/database.provider.js';
import { SessionService } from '../src/modules/auth/session.service.js';

const rqc: AuthUser = {
  id: '00000000-0000-4000-8000-000000000001',
  nik: '123456',
  name: 'RQC',
  role: 'RQC',
  mustChangePassword: false,
};

describe('SessionGuard', () => {
  const findUser = vi.fn<(token: string) => Promise<AuthUser | null>>();
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DRIZZLE)
      .useValue({})
      .overrideProvider(SessionService)
      .useValue({ readCookie: () => 'token', findUser })
      .compile();

    app = moduleRef.createNestApplication<INestApplication<App>>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('password awal belum diganti', () => {
    const pending = { ...rqc, mustChangePassword: true };

    it('menolak route kerja dengan PASSWORD_CHANGE_REQUIRED', async () => {
      findUser.mockResolvedValue(pending);

      const response = await request(app.getHttpServer()).get('/api/v1/workload/today').expect(403);

      expect(response.body).toMatchObject({ error: { code: 'PASSWORD_CHANGE_REQUIRED' } });
    });

    it('tetap mengizinkan /auth/me', async () => {
      findUser.mockResolvedValue(pending);

      const response = await request(app.getHttpServer()).get('/api/v1/auth/me').expect(200);

      expect(response.body.data).toEqual(pending);
    });

    it('tetap mengizinkan ganti password', async () => {
      findUser.mockResolvedValue(pending);

      // Ditolak validasi (bukan guard), artinya route bisa dicapai.
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/change-password')
        .set('X-Requested-With', 'rqc-web')
        .send({ currentPassword: 'lama', newPassword: 'pendek' })
        .expect(400);

      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    });
  });

  it.each(['SPV', 'ADMIN'] as const)('menolak role %s di route khusus RQC', async (role) => {
    findUser.mockResolvedValue({ ...rqc, role });

    const response = await request(app.getHttpServer()).get('/api/v1/workload/today').expect(403);

    expect(response.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
  });

  it('menolak sesi yang tidak dikenal', async () => {
    findUser.mockResolvedValue(null);

    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });
});
