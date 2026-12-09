import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, setUnauthorizedHandler } from './api-client';

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
});

describe('apiRequest', () => {
  it('mengirim cookie dan memakai base URL dari environment', async () => {
    const fetchMock = respond(200, { success: true, message: 'OK', data: 1, meta: null });

    await expect(apiRequest<number>('/x')).resolves.toMatchObject({ data: 1 });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/x');
    expect(init?.credentials).toBe('include');
  });

  it('tidak menetapkan Content-Type untuk FormData', async () => {
    const fetchMock = respond(201, { success: true, message: 'OK', data: null, meta: null });

    await apiRequest('/upload', { method: 'POST', body: new FormData() });

    const headers = fetchMock.mock.calls[0]![1]?.headers as Headers;
    expect(headers.has('Content-Type')).toBe(false);
  });

  it('memanggil handler saat 401', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond(401, {
      success: false,
      message: 'Sesi berakhir',
      error: { code: 'UNAUTHENTICATED', details: [] },
    });

    await expect(apiRequest('/x')).rejects.toMatchObject({ kind: 'unauthorized', status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('meneruskan detail validasi', async () => {
    const details = [{ path: 'nik', message: 'wajib diisi' }];
    respond(400, {
      success: false,
      message: 'Validation failed',
      error: { code: 'VALIDATION_ERROR', details },
    });

    await expect(apiRequest('/x')).rejects.toMatchObject({ kind: 'validation', details });
  });

  it('membedakan kegagalan jaringan', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/x')).rejects.toMatchObject({ kind: 'network', status: null });
  });
});
