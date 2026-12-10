import { type APIRequestContext } from '@playwright/test';

import { API, call, CSRF, expect, freshCell, loginApi, RQC, test } from './helpers';

interface Counts {
  ok: number;
  notOk: number;
  total: number;
  okPct: number;
  notOkPct: number;
}
interface Rank extends Counts {
  name: string;
  detail: string;
}
interface Overview {
  summary: Counts;
  cellOptions: number[];
  rqcOptions: { nik: string; name: string }[];
  top: { factories: Rank[]; cells: Rank[]; points: Rank[]; rqcs: Rank[] };
  areas: (Counts & { name: string; processes: (Counts & { points: Counts[] })[] })[];
}

const overview = async (request: APIRequestContext, query = '') =>
  (await call<Overview>(request, 'GET', `/dashboard/overview${query}`)).body.data;

test.describe('Dashboard View (publik)', () => {
  test('terbuka tanpa login dan menampilkan kartu OK / NOT OK', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard OK / Not OK' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^OK/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^NOT OK/ })).toBeVisible();
  });

  test('rumus: OK + Not OK = total dan jumlah area = ringkasan', async ({ page }) => {
    const data = await overview(page.request);
    const { summary } = data;
    expect(summary.ok + summary.notOk).toBe(summary.total);
    if (summary.total > 0) {
      expect(summary.okPct + summary.notOkPct).toBeCloseTo(100, 0);
      expect(summary.okPct).toBeCloseTo((summary.ok / summary.total) * 100, 1);
    }
    expect(data.areas.reduce((sum, area) => sum + area.ok, 0)).toBe(summary.ok);
    expect(data.areas.reduce((sum, area) => sum + area.notOk, 0)).toBe(summary.notOk);
    for (const area of data.areas) {
      expect(area.processes.reduce((sum, p) => sum + p.total, 0)).toBe(area.total);
      for (const process of area.processes) {
        expect(process.points.reduce((sum, p) => sum + p.total, 0)).toBe(process.total);
      }
    }
  });

  test('klik kartu membuka daftar proses', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('button', { name: /^OK/ }).click();
    await expect(page.getByRole('heading', { name: 'Daftar proses OK' })).toBeVisible();
    await page.getByRole('button', { name: /^NOT OK/ }).click();
    await expect(page.getByRole('heading', { name: 'Daftar proses Not OK' })).toBeVisible();
  });

  test('rentang tanggal terbalik menghasilkan nol, bukan error', async ({ page }) => {
    const data = await overview(page.request, '?from=2026-12-31&to=2026-01-01');
    expect(data.summary.total).toBe(0);
    expect(data.areas).toEqual([]);
  });

  test('parameter tidak valid ditolak (400)', async ({ page }) => {
    expect((await call(page.request, 'GET', '/dashboard/overview?from=kemarin')).status).toBe(400);
    expect((await call(page.request, 'GET', '/dashboard/rows')).status).toBe(400);
    expect((await call(page.request, 'GET', '/dashboard/items/bukan-uuid')).status).toBe(400);
  });

  test('item dan foto yang tidak ada mengembalikan 404', async ({ page }) => {
    const id = '00000000-0000-4000-8000-000000000000';
    expect((await call(page.request, 'GET', `/dashboard/items/${id}`)).status).toBe(404);
    expect((await page.request.get(`${API}/dashboard/photos/${id}`)).status()).toBe(404);
  });

  test('Cell yang masih draft tidak dihitung dan tidak bisa dibuka', async ({ page }) => {
    await loginApi(page.request, RQC);
    const before = (await overview(page.request)).summary;

    const { items } = await freshCell(page.request);
    for (const item of items.slice(0, 5)) {
      await call(page.request, 'PATCH', `/workload/items/${item.id}`, {
        result: 'NOT_OK',
        remarks: 'uji',
      });
    }

    expect((await overview(page.request)).summary).toEqual(before);
    expect((await call(page.request, 'GET', `/dashboard/items/${items[0]!.id}`)).status).toBe(404);
  });

  test('dashboard hanya membaca: POST/PATCH/DELETE ditolak', async ({ page }) => {
    for (const method of ['POST', 'PATCH', 'DELETE'] as const) {
      const response = await page.request.fetch(`${API}/dashboard/overview`, {
        method,
        headers: CSRF,
      });
      expect(response.status(), method).toBeGreaterThanOrEqual(400);
    }
  });
  test('filter Cell dan RQC mempersempit hasil, pilihan filter tersedia', async ({ page }) => {
    const all = await overview(page.request);
    for (const cell of all.cellOptions.slice(0, 2)) {
      const filtered = await overview(page.request, `?cell=${cell}`);
      expect(filtered.summary.total).toBeLessThanOrEqual(all.summary.total);
      expect(filtered.summary.total).toBeGreaterThan(0);
    }
    for (const rqc of all.rqcOptions.slice(0, 2)) {
      const filtered = await overview(page.request, `?rqc=${rqc.nik}`);
      expect(filtered.summary.total).toBeLessThanOrEqual(all.summary.total);
      expect(filtered.summary.total).toBeGreaterThan(0);
      for (const row of filtered.top.rqcs) expect(row.detail).toBe(rqc.nik);
    }
    expect((await overview(page.request, '?rqc=tidak-ada')).summary.total).toBe(0);
  });

  test('Top 5: urut Not OK terbanyak, maksimal 5, hanya yang punya Not OK', async ({ page }) => {
    const { top, summary } = await overview(page.request);
    for (const list of [top.factories, top.cells, top.points, top.rqcs]) {
      expect(list.length).toBeLessThanOrEqual(5);
      expect(list.every((row) => row.notOk > 0)).toBe(true);
      expect(list.map((row) => row.notOk)).toEqual(
        [...list.map((row) => row.notOk)].sort((a, b) => b - a),
      );
      expect(list.reduce((sum, row) => sum + row.notOk, 0)).toBeLessThanOrEqual(summary.notOk);
    }
  });

  test('Top Factory sama dengan jumlah Not OK ringkasan bila semua Factory', async ({ page }) => {
    const { top, summary } = await overview(page.request);
    const sum = top.factories.reduce((acc, row) => acc + row.notOk, 0);
    expect(sum).toBe(summary.notOk);
  });

  test('Cell tidak valid ditolak (400)', async ({ page }) => {
    expect((await call(page.request, 'GET', '/dashboard/overview?cell=abc')).status).toBe(400);
    expect((await call(page.request, 'GET', '/dashboard/overview?cell=0')).status).toBe(400);
  });

  test('halaman menampilkan filter Cell, Nama RQC, dan Top 5', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByLabel('Cell')).toBeVisible();
    await expect(page.getByLabel('Nama RQC')).toBeVisible();
    for (const title of ['Top Factory', 'Top Cell', 'Top Point', 'Top RQC']) {
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
    }
  });
});
