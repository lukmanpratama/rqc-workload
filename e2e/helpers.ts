import { type APIRequestContext, expect, type Page, test as base } from '@playwright/test';

export const API = process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1';
export const RQC = { nik: '999001', password: 'uji-coba-lokal' };
export const ADMIN = { nik: 'admin', password: process.env.E2E_ADMIN_PASSWORD ?? '' };
export const CSRF = { 'X-Requested-With': 'rqc-web' };

/**
 * Setiap tes gagal bila halaman melempar error JavaScript yang tidak tertangkap
 * atau ada request ke API yang berakhir 5xx.
 */
export const test = base.extend<{ watchErrors: void }>({
  watchErrors: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
      page.on('response', (response) => {
        if (response.status() >= 500) problems.push(`${response.status()} ${response.url()}`);
      });
      await use();
      expect(problems, 'error di halaman').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

interface Envelope<T> {
  success: boolean;
  message: string;
  data: T;
}

/** Panggilan API dengan sesi milik `request` (cookie ikut tersimpan di konteks). */
export async function call<T = unknown>(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  data?: object,
): Promise<{ status: number; body: Envelope<T> }> {
  const response = await request.fetch(`${API}${path}`, { method, headers: CSRF, data });
  return {
    status: response.status(),
    body: (await response.json().catch(() => ({}))) as Envelope<T>,
  };
}

export async function loginApi(
  request: APIRequestContext,
  account: { nik: string; password: string },
) {
  const result = await call(request, 'POST', '/auth/login', account);
  expect(result.status, `login ${account.nik}`).toBe(200);
}

export async function loginUi(page: Page, account: { nik: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('NIK').fill(account.nik);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Masuk' }).click();
}

export interface ItemDto {
  id: string;
  type: 'STANDARD' | 'VALIDATION';
  title: string;
  startTime: string;
  result: string | null;
  details: string[];
}
export interface CellDto {
  id: string;
  blocks: { startTime: string; items: ItemDto[] }[];
  submittedAt: string | null;
}
interface ChecklistDto {
  id: string;
  cells: CellDto[];
}

/** Menyiapkan satu Cell kosong (Factory 1, Cell 02) milik akun uji. */
export async function freshCell(
  request: APIRequestContext,
): Promise<{ cell: CellDto; items: ItemDto[] }> {
  const existing = await call<{ checklist: ChecklistDto | null }>(
    request,
    'GET',
    '/workload/today',
  );
  for (const cell of existing.body.data.checklist?.cells ?? []) {
    await call(request, 'DELETE', `/workload/cells/${cell.id}`);
  }
  const factories = await call<{ factories: { id: number; name: string }[] }>(
    request,
    'GET',
    '/workload/today',
  );
  const factory = factories.body.data.factories.find((f) => f.name === 'Factory 1')!;
  const added = await call<ChecklistDto>(request, 'POST', '/workload/daily', {
    cells: [{ factoryId: factory.id, cellNumber: 2 }],
  });
  expect(added.status).toBe(201);
  const cell = added.body.data.cells[0]!;
  return { cell, items: cell.blocks.flatMap((block) => block.items) };
}
