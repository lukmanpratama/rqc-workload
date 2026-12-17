import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ME_KEY } from '@/features/auth/use-auth';

import { HomePage } from './home-page';

function renderAs(role: 'RQC' | 'SPV') {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    Response.json({
      success: true,
      message: 'OK',
      data: { date: '2026-12-09', checklist: null, factories: [] },
      meta: null,
    }),
  );
  vi.stubGlobal('fetch', fetchMock);

  const client = new QueryClient();
  client.setQueryData(ME_KEY, { id: '1', nik: '999001', name: 'RQC UJI', role });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('HomePage', () => {
  it('menawarkan mulai checklist bila belum ada checklist hari ini', async () => {
    renderAs('RQC');

    expect(await screen.findByRole('link', { name: 'Mulai checklist' })).toBeTruthy();
    expect(screen.getByText('Belum dimulai')).toBeTruthy();
  });

  it('menampilkan MD Calibration pada Report Menu untuk RQC', async () => {
    renderAs('RQC');

    expect(await screen.findByRole('link', { name: /MD Calibration/ })).toBeTruthy();
  });

  it('tidak meminta data workload untuk akun SPV', () => {
    const fetchMock = renderAs('SPV');

    expect(screen.getByText(/Monitoring checklist RQC belum tersedia/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
