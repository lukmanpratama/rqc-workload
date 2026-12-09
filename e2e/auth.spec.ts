import { type Page } from '@playwright/test';

import { ADMIN, API, call, CSRF, expect, loginApi, loginUi, RQC, test } from './helpers';

test.describe('Login dan hak akses', () => {
  test('tombol lihat password membuka dan menyembunyikan isinya', async ({ page }) => {
    await page.goto('/login');
    const password = page.getByLabel('Password', { exact: true });
    await password.fill('rahasia-123');
    await expect(password).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Lihat password' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Sembunyikan password' }).click();
    await expect(password).toHaveAttribute('type', 'password');
  });

  test('password salah menampilkan pesan, tanpa pindah halaman', async ({ page }) => {
    await loginUi(page, { nik: RQC.nik, password: 'password-salah' });
    await expect(page.getByRole('alert')).toHaveText('NIK atau password salah');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('NIK tidak terdaftar mendapat pesan yang sama dengan password salah', async ({ page }) => {
    await loginUi(page, { nik: '000000', password: 'apa-saja-123' });
    await expect(page.getByRole('alert')).toHaveText('NIK atau password salah');
  });

  test('formulir kosong tidak terkirim', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('Go to dashboard membuka dashboard tanpa login', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Go to dashboard' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Dashboard OK / Not OK' })).toBeVisible();
  });

  for (const path of ['/', '/admin', '/admin/po', '/admin/points']) {
    test(`tanpa login ${path} diarahkan ke halaman masuk`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    });
  }

  test('RQC yang membuka /admin dikembalikan ke beranda RQC', async ({ page }) => {
    await loginUi(page, RQC);
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto('/admin/po');
    await expect(page).not.toHaveURL(/\/admin/);
  });

  test('sesi berakhir setelah keluar', async ({ page }) => {
    await loginUi(page, RQC);
    await expect(page).not.toHaveURL(/\/login/);
    await call(page.request, 'POST', '/auth/logout');
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });

  test.describe('Lupa password', () => {
    const fill = async (page: Page, nik: string, name: string) => {
      await page.goto('/login');
      await page.getByRole('link', { name: 'Lupa password?' }).click();
      await page.getByLabel('NIK').fill(nik);
      await page.getByLabel(/^Nama lengkap/).fill(name);
      await page.getByLabel(/^Password baru/).fill('password-baru-1');
    };

    test('konfirmasi password yang berbeda menonaktifkan tombol', async ({ page }) => {
      await fill(page, RQC.nik, 'RQC UJI COBA');
      await page.getByLabel('Ulangi password baru').fill('password-lain-2');
      await expect(page.getByRole('button', { name: 'Ganti password' })).toBeDisabled();
    });

    test('nama yang tidak cocok ditolak dan password lama tetap berlaku', async ({ page }) => {
      await fill(page, RQC.nik, 'Orang Lain');
      await page.getByLabel('Ulangi password baru').fill('password-baru-1');
      await page.getByRole('button', { name: 'Ganti password' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
      await loginApi(page.request, RQC);
    });

    test('akun Admin tidak bisa direset lewat form publik', async ({ page }) => {
      const result = await call(page.request, 'POST', '/auth/reset-password', {
        nik: 'admin',
        name: 'Administrator',
        password: 'password-baru-1',
      });
      expect(result.status).toBeGreaterThanOrEqual(400);
      expect(result.status).toBeLessThan(500);
    });

    test('password baru yang terlalu pendek ditolak server', async ({ page }) => {
      const result = await call(page.request, 'POST', '/auth/reset-password', {
        nik: RQC.nik,
        name: 'RQC UJI COBA',
        password: 'abc',
      });
      expect(result.status).toBe(400);
    });
  });

  test.describe('API', () => {
    test('POST tanpa header CSRF ditolak', async ({ page }) => {
      const response = await page.request.post(`${API}/auth/login`, { data: RQC });
      expect(response.status()).toBe(403);
    });

    test('Origin yang tidak terdaftar ditolak', async ({ page }) => {
      const response = await page.request.post(`${API}/auth/login`, {
        data: RQC,
        headers: { ...CSRF, Origin: 'https://situs-lain.example' },
      });
      expect(response.status()).toBe(403);
    });

    test('route yang butuh login mengembalikan 401', async ({ page }) => {
      for (const path of ['/auth/me', '/workload/today', '/admin/points', '/admin/cells']) {
        expect((await call(page.request, 'GET', path)).status, path).toBe(401);
      }
    });

    test('RQC tidak dapat memakai API admin (403)', async ({ page }) => {
      await loginApi(page.request, RQC);
      for (const path of ['/admin/points', '/admin/po-masters', '/admin/cells']) {
        expect((await call(page.request, 'GET', path)).status, path).toBe(403);
      }
    });

    test('Admin tidak dapat memakai API checklist RQC (403)', async ({ page }) => {
      test.skip(!ADMIN.password, 'E2E_ADMIN_PASSWORD belum diisi');
      await loginApi(page.request, ADMIN);
      expect((await call(page.request, 'GET', '/workload/today')).status).toBe(403);
    });

    test('body tidak valid mengembalikan 400, bukan 500', async ({ page }) => {
      expect((await call(page.request, 'POST', '/auth/login', { nik: 123 })).status).toBe(400);
      expect((await call(page.request, 'POST', '/auth/login', {})).status).toBe(400);
    });
  });
});
