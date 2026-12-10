import { type APIRequestContext } from '@playwright/test';

import { API, call, CSRF, expect, freshCell, type ItemDto, loginApi, RQC, test } from './helpers';

const patch = (request: APIRequestContext, itemId: string, body: object) =>
  call(request, 'PATCH', `/workload/items/${itemId}`, body);

type Item = {
  id: string;
  type: string;
  result: string | null;
  remarks: string;
  findings: { id: string }[];
};
type Checklist = { cells: { blocks: { items: Item[] }[] }[] };

const findItem = (body: unknown, id: string): Item | undefined =>
  (body as Checklist).cells[0]!.blocks.flatMap((block) => block.items).find((i) => i.id === id);

test.describe('Checklist RQC', () => {
  test.beforeEach(async ({ page }) => {
    await loginApi(page.request, RQC);
  });

  test('Cell baru berisi seluruh point aktif tanpa sub-point', async ({ page }) => {
    const { items } = await freshCell(page.request);
    expect(items.length).toBeGreaterThanOrEqual(38);
    expect(items.filter((item) => item.details.length > 0)).toEqual([]);
    expect(items.filter((item) => item.type === 'VALIDATION')).toHaveLength(3);
    expect(items.every((item) => item.result === null)).toBe(true);
  });

  test('Remarks hanya muncul saat NOT OK dan wajib diisi', async ({ page }) => {
    await freshCell(page.request);
    await page.goto('/workload');

    await page.getByRole('button', { name: /08:00 – 09:00/ }).click();
    const item = page.getByRole('listitem').filter({ hasText: 'Mold BPM' }).first();
    const remarks = item.getByLabel(/Remarks/);

    await item.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(remarks).toHaveCount(0);

    await item.getByRole('button', { name: 'NOT OK', exact: true }).click();
    await expect(remarks).toBeVisible();

    await remarks.fill('Kode mold tidak sesuai');
    await remarks.blur();

    await item.getByRole('button', { name: 'NA', exact: true }).click();
    await expect(remarks).toHaveCount(0);
  });

  test.describe('aturan server', () => {
    test('hasil yang tidak dikenal ditolak (400)', async ({ page }) => {
      const { items } = await freshCell(page.request);
      expect((await patch(page.request, items[0]!.id, { result: 'MAYBE' })).status).toBe(400);
      expect((await patch(page.request, items[0]!.id, {})).status).toBe(400);
    });

    test('remarks dikosongkan untuk NA dan untuk NOT OK validasi', async ({ page }) => {
      const { items } = await freshCell(page.request);
      const standard = items.find((i) => i.type === 'STANDARD')!;
      const validation = items.find((i) => i.type === 'VALIDATION')!;

      await patch(page.request, standard.id, { result: 'NOT_OK' });
      let r = await patch(page.request, standard.id, { remarks: 'ada temuan' });
      expect(findItem(r.body.data, standard.id)!.remarks).toBe('ada temuan');
      r = await patch(page.request, standard.id, { result: 'NA' });
      expect(findItem(r.body.data, standard.id)!.remarks).toBe('');

      await patch(page.request, validation.id, { result: 'NOT_OK' });
      r = await patch(page.request, validation.id, { remarks: 'tidak boleh tersimpan' });
      expect(findItem(r.body.data, validation.id)!.remarks).toBe('');
    });

    test('validasi NOT OK otomatis membuat satu Defect Finding', async ({ page }) => {
      const { items } = await freshCell(page.request);
      const validation = items.find((i) => i.type === 'VALIDATION')!;
      const r = await patch(page.request, validation.id, { result: 'NOT_OK' });
      expect(findItem(r.body.data, validation.id)!.findings).toHaveLength(1);
    });

    test('foto yang bukan gambar ditolak', async ({ page }) => {
      const { items } = await freshCell(page.request);
      const validation = items.find((i) => i.type === 'VALIDATION')!;
      const r = await patch(page.request, validation.id, { result: 'NOT_OK' });
      const finding = findItem(r.body.data, validation.id)!.findings[0]!;

      const upload = await page.request.post(`${API}/workload/findings/${finding.id}/photos`, {
        headers: CSRF,
        multipart: {
          photo: {
            name: 'catatan.txt',
            mimeType: 'image/jpeg',
            buffer: Buffer.from('bukan gambar'),
          },
        },
      });
      expect(upload.status()).toBeGreaterThanOrEqual(400);
      expect(upload.status()).toBeLessThan(500);
    });

    test('Cell yang belum lengkap tidak bisa dikirim', async ({ page }) => {
      const { cell } = await freshCell(page.request);
      const r = await call(page.request, 'POST', `/workload/cells/${cell.id}/submit`);
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(r.status).toBeLessThan(500);
    });

    test('item milik orang lain / tidak ada mengembalikan 404', async ({ page }) => {
      const r = await patch(page.request, '00000000-0000-4000-8000-000000000000', {
        result: 'OK',
      });
      expect(r.status).toBe(404);
    });

    test('Cell terkirim tidak bisa diubah atau dihapus (409)', async ({ page }) => {
      const { cell, items } = await freshCell(page.request);
      const options = await call<{ model: string }[]>(
        page.request,
        'GET',
        `/workload/cells/${cell.id}/model-options`,
      );
      test.skip(options.body.data.length === 0, 'Master Model kosong');
      const selectedModel = options.body.data[0]!.model;
      const lowercaseMatches = await call<{ model: string }[]>(
        page.request,
        'GET',
        `/workload/cells/${cell.id}/model-options?q=${encodeURIComponent(selectedModel.toLowerCase())}`,
      );
      expect(lowercaseMatches.body.data.map((option) => option.model)).toContain(selectedModel);
      await call(page.request, 'PATCH', `/workload/cells/${cell.id}`, {
        model: selectedModel,
      });

      for (const item of items as ItemDto[]) await patch(page.request, item.id, { result: 'OK' });
      const sent = await call(page.request, 'POST', `/workload/cells/${cell.id}/submit`);
      expect(sent.status).toBeLessThan(300);

      expect((await patch(page.request, items[0]!.id, { result: 'NOT_OK' })).status).toBe(409);
      expect((await call(page.request, 'DELETE', `/workload/cells/${cell.id}`)).status).toBe(409);
    });
  });
});
