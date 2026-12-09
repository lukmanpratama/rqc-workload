import type { AuthUser } from '@rqc/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChangePasswordPage } from './change-password-page';
import { CHANGE_PASSWORD_PATH, RequireAuth } from './require-auth';
import { ME_KEY } from './use-auth';

const pending: AuthUser = {
  id: 'u1',
  nik: '123456',
  name: 'RQC Uji',
  role: 'RQC',
  mustChangePassword: true,
};

function renderApp(user: AuthUser, start = '/') {
  const client = new QueryClient();
  client.setQueryData(ME_KEY, user);
  const router = createMemoryRouter(
    [
      {
        element: <RequireAuth />,
        children: [
          { path: CHANGE_PASSWORD_PATH, element: <ChangePasswordPage /> },
          { path: '/', element: <p>Halaman Home</p> },
        ],
      },
    ],
    { initialEntries: [start] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Ganti password', () => {
  it('mengarahkan pengguna dengan password awal ke layar ganti password', async () => {
    const router = renderApp(pending);

    expect(await screen.findByText(/masih password awal/)).toBeTruthy();
    expect(router.state.location.pathname).toBe(CHANGE_PASSWORD_PATH);
  });

  it('tidak mengirim bila ulangan password berbeda', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderApp(pending, CHANGE_PASSWORD_PATH);

    fill('Password saat ini', 'awal-123');
    fill('Password baru', 'rahasia-baru-1');
    fill('Ulangi password baru', 'rahasia-baru-2');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan password' }));

    expect(await screen.findByText('Ulangan password baru tidak sama')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('masuk ke Home setelah password berhasil diganti', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        success: true,
        message: 'Password berhasil diganti',
        data: { ...pending, mustChangePassword: false },
        meta: null,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const router = renderApp(pending, CHANGE_PASSWORD_PATH);

    fill('Password saat ini', 'awal-123');
    fill('Password baru', 'rahasia-baru-1');
    fill('Ulangi password baru', 'rahasia-baru-1');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan password' }));

    expect(await screen.findByText('Halaman Home')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('http://api.test/api/v1/auth/change-password');
    expect(JSON.parse(init?.body as string)).toEqual({
      currentPassword: 'awal-123',
      newPassword: 'rahasia-baru-1',
    });
  });
});
