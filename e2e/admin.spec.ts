import { type Page } from '@playwright/test';

import { ADMIN, API, call, CSRF, expect, loginApi, loginUi, test } from './helpers';

test.describe('Admin Dashboard', () => {
  test.skip(!ADMIN.password, 'E2E_ADMIN_PASSWORD belum diisi');

  test('admin masuk langsung ke Data Checklist', async ({ page }) => {
    await loginUi(page, ADMIN);
    await expect(page).toHaveURL(/\/admin\/checklists$/);
    for (const tab of ['Data Checklist', 'Master PO', 'Master Defect', 'Master Point SOP']) {
      await expect(page.getByRole('link', { name: tab, exact: true })).toBeVisible();
    }
  });

  test('semua halaman admin terbuka tanpa error', async ({ page }) => {
    await loginUi(page, ADMIN);
    for (const tab of ['Master PO', 'Master Defect', 'Master Point SOP', 'Data Checklist']) {
      await page.getByRole('link', { name: tab, exact: true }).click();
      await expect(page.getByRole('heading', { name: tab })).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    }
  });

  test('Master Point SOP berisi 38 point aktif sesuai Excel', async ({ page }) => {
    await loginApi(page.request, ADMIN);
    const points = await call<{ isActive: boolean; type: string }[]>(
      page.request,
      'GET',
      '/admin/points',
    );
    const active = points.body.data.filter((point) => point.isActive);
    expect(active).toHaveLength(38);
    expect(active.filter((point) => point.type === 'VALIDATION')).toHaveLength(3);
  });

  test.describe('Master Defect', () => {
    const NAME = 'ZZ-E2E Defect';

    test.afterEach(async ({ page }) => {
      await loginApi(page.request, ADMIN);
      const found = await call<{ id: number }[]>(
        page.request,
        'GET',
        `/admin/defect-masters?q=${NAME}`,
      );
      for (const row of found.body.data) {
        await call(page.request, 'DELETE', `/admin/defect-masters/${row.id}`);
      }
    });

    const add = async (page: Page, name: string) => {
      await page.getByRole('button', { name: '+ Tambah' }).click();
      await page.getByLabel(/^Area/).fill('Cutting');
      await page.getByLabel(/^Defect Name/).fill(name);
      await page.getByLabel('Deskripsi').fill('Dibuat oleh tes otomatis.');
      await page.getByRole('button', { name: 'Simpan' }).click();
    };

    test('tambah, cari, ubah, dan hapus', async ({ page }) => {
      page.on('dialog', (dialog) => void dialog.accept());
      await loginUi(page, ADMIN);
      await page.getByRole('link', { name: 'Master Defect', exact: true }).click();

      await add(page, NAME);
      await expect(page.getByRole('status')).toHaveText('Data ditambahkan.');

      await page.getByRole('searchbox').fill(NAME);
      const row = page.getByRole('row').filter({ hasText: NAME });
      await expect(row).toHaveCount(1);

      await row.getByRole('button', { name: 'Ubah' }).click();
      await page.getByLabel('Deskripsi').fill('Sudah diubah.');
      await page.getByRole('button', { name: 'Simpan' }).click();
      await expect(page.getByRole('row').filter({ hasText: 'Sudah diubah.' })).toHaveCount(1);

      await page
        .getByRole('row')
        .filter({ hasText: NAME })
        .getByRole('button', { name: 'Hapus' })
        .click();
      await expect(page.getByRole('row').filter({ hasText: NAME })).toHaveCount(0);
    });

    test('defect kembar ditolak dengan pesan jelas', async ({ page }) => {
      await loginUi(page, ADMIN);
      await page.getByRole('link', { name: 'Master Defect', exact: true }).click();
      await add(page, NAME);
      await expect(page.getByRole('status')).toBeVisible();
      await add(page, NAME);
      await expect(page.getByRole('alert')).toHaveText('Defect tersebut sudah ada di area itu');
    });

    test('nama kosong ditolak server (400)', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      const r = await call(page.request, 'POST', '/admin/defect-masters', {
        area: 'Cutting',
        name: '   ',
      });
      expect(r.status).toBe(400);
    });

    test('hapus data yang tidak ada mengembalikan 404', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      const r = await call(page.request, 'DELETE', '/admin/defect-masters/999999999');
      expect(r.status).toBe(404);
    });
  });

  test.describe('Import dan ekspor CSV', () => {
    test.afterEach(async ({ page }) => {
      await loginApi(page.request, ADMIN);
      const found = await call<{ id: number }[]>(page.request, 'GET', '/admin/po-masters?q=ZZE2E');
      for (const row of found.body.data) {
        await call(page.request, 'DELETE', `/admin/po-masters/${row.id}`);
      }
    });

    const upload = (page: Page, content: string, mode = 'append') =>
      page.request.post(`${API}/admin/po-masters/import?mode=${mode}`, {
        headers: CSRF,
        multipart: { file: { name: 'po.csv', mimeType: 'text/csv', buffer: Buffer.from(content) } },
      });

    test('import PO menambah lalu memperbarui, baris kembar dilewati', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      const csv =
        'PO;ARTIKEL;MODEL;DESTINATION;CELL;FACTORY\r\n' +
        'ZZE2E01;A1;Model Satu;Jakarta;F1-01;F1\r\n' +
        'ZZE2E01;A1;Model Satu;Jakarta;F1-01;F1\r\n' +
        'ZZE2E02;A2;Model Dua;Bandung;F1-01;F1\r\n';
      const first = await (await upload(page, csv)).json();
      expect(first.data).toEqual({ added: 2, updated: 0, skipped: 1 });
      const second = await (await upload(page, csv)).json();
      expect(second.data).toEqual({ added: 0, updated: 2, skipped: 1 });
    });

    test('file tanpa kolom wajib ditolak (400)', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      const response = await upload(page, 'a;b\r\n1;2\r\n');
      expect(response.status()).toBe(400);
      expect((await response.json()).message).toContain('Kolom yang wajib ada');
    });

    test('file kosong ditolak (4xx)', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      const status = (await upload(page, '')).status();
      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(500);
    });

    test('ekspor menghasilkan CSV dengan header yang benar', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      for (const [path, header] of [
        ['po-masters-export', 'PO;ARTIKEL;MODEL;DESTINATION;CELL;FACTORY'],
        ['defect-masters-export', 'AREA;DEFECT NAME'],
        ['cells-export', 'FACTORY;CELL;NIK;RQC'],
      ] as const) {
        const response = await page.request.get(`${API}/admin/${path}`);
        expect(response.status(), path).toBe(200);
        expect(response.headers()['content-type']).toContain('text/csv');
        expect((await response.text()).replace(/^﻿/, '')).toContain(header);
      }
    });
  });

  test.describe('Data Checklist', () => {
    const missing = '00000000-0000-4000-8000-000000000000';

    test('point / Cell yang tidak ada mengembalikan 404, body kosong 400', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      expect(
        (await call(page.request, 'PATCH', `/admin/items/${missing}`, { result: 'OK' })).status,
      ).toBe(404);
      expect((await call(page.request, 'DELETE', `/admin/cells/${missing}`)).status).toBe(404);
      expect((await call(page.request, 'PATCH', `/admin/items/${missing}`, {})).status).toBe(400);
    });

    test('filter tidak valid ditolak (400)', async ({ page }) => {
      await loginApi(page.request, ADMIN);
      expect((await call(page.request, 'GET', '/admin/cells?from=kemarin')).status).toBe(400);
      expect((await call(page.request, 'GET', '/admin/cells?page=0')).status).toBe(400);
    });
  });
});
