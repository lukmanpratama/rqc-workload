import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ME_KEY } from '@/features/auth/use-auth';

import { HomePage } from './home-page';

function renderAs(role: 'RQC' | 'SPV', building = 'Factory 1', area = 'Cell') {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.includes('/md-calibration/machines/today')) {
      return Response.json({ success: true, message: 'OK', data: [], meta: null });
    }
    return Response.json({
      success: true,
      message: 'OK',
      data: { date: '2026-12-09', checklist: null, checklists: [], factories: [] },
      meta: null,
    });
  });
  vi.stubGlobal('fetch', fetchMock);

  const client = new QueryClient();
  client.setQueryData(ME_KEY, { id: '1', nik: '999001', name: 'RQC UJI', role, building, area });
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
    expect(screen.getAllByText('Belum dimulai').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: /RQC Cut to Box/ })).toBeTruthy();
  });

  it('menampilkan MD Calibration pada Report Menu untuk RQC Cell', async () => {
    renderAs('RQC');

    expect(await screen.findByRole('link', { name: /MD Calibration/ })).toBeTruthy();
  });

  it('menampilkan semua menu Bottom + MD Calibration untuk user dengan building Bottom', async () => {
    renderAs('RQC', 'Bottom 1', 'Hot Press');
    expect(await screen.findByRole('link', { name: /RQC Bottom – Hot Press/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /RQC Bottom – Stockfit/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /RQC Bottom – Rolling Compound/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /MD Calibration/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /RQC Cut to Box/ })).toBeNull();
    cleanup();

    renderAs('RQC', 'Bottom 2', 'Stockfit');
    expect(await screen.findByRole('link', { name: /RQC Bottom – Hot Press/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /RQC Bottom – Stockfit/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /RQC Bottom – Rolling Compound/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /MD Calibration/ })).toBeTruthy();
    cleanup();

    renderAs('RQC', 'AQL', 'Metal Detector (FG, 100% Inline)');
    expect(screen.queryByRole('link', { name: /RQC Cut to Box/ })).toBeNull();
    expect(screen.getByRole('link', { name: /MD Calibration/ })).toBeTruthy();
    cleanup();

    renderAs('RQC', 'Bottom 2', 'All');
    expect(await screen.findByRole('link', { name: /RQC Cut to Box/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /RQC Bottom – Hot Press/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /RQC Bottom – Stockfit/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /RQC Bottom – Rolling Compound/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /MD Calibration/ })).toBeTruthy();
  });

  it('tidak meminta data workload untuk akun SPV dan menampilkan Report Menu', () => {
    const fetchMock = renderAs('SPV');

    expect(screen.getByText('Report Stopline')).toBeTruthy();
    expect(screen.getByText('Product Quality Review')).toBeTruthy();
    expect(screen.getAllByText(/Report belum siap karena belum ada form inputnya/)).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('menampilkan status Sedang diisi pada semua report menu yang sudah memiliki data hari ini', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('/md-calibration/machines/today')) {
        return Response.json({
          success: true,
          message: 'OK',
          data: [
            {
              machine: {
                id: 'm1',
                serialNumber: 'SN-1',
                factory: 'Bottom 1',
                areaCalibration: 'Hot Press',
                cell: 'Cell 01',
              },
              session: {
                id: 's1',
                slots: [
                  {
                    id: 'sl1',
                    status: 'IN_PROGRESS',
                    acrylic: 'PASS',
                    ferrous: null,
                    ferrousAcrylic: null,
                    nonFerrous: null,
                    conditionalMachine: null,
                  },
                ],
              },
            },
          ],
          meta: null,
        });
      }
      return Response.json({
        success: true,
        message: 'OK',
        data: {
          date: '2026-12-24',
          checklist: null,
          checklists: [
            {
              id: 'chk-hp',
              date: '2026-12-24',
              checklistType: 'BOTTOM_HOTPRESS',
              status: 'DRAFT',
              submittedAt: null,
              cells: [
                {
                  id: 'cell-hp',
                  factoryId: 5,
                  factoryName: 'Bottom 1',
                  cellNumber: 1,
                  poNumber: '',
                  article: '',
                  model: '',
                  areaModels: {},
                  destination: '',
                  submittedAt: null,
                  blocks: [],
                },
              ],
            },
            {
              id: 'chk-sf',
              date: '2026-12-24',
              checklistType: 'BOTTOM_STOCKFIT',
              status: 'DRAFT',
              submittedAt: null,
              cells: [
                {
                  id: 'cell-sf',
                  factoryId: 5,
                  factoryName: 'Bottom 1',
                  cellNumber: 2,
                  poNumber: '',
                  article: '',
                  model: '',
                  areaModels: {},
                  destination: '',
                  submittedAt: null,
                  blocks: [],
                },
              ],
            },
          ],
          factories: [],
        },
        meta: null,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient();
    client.setQueryData(ME_KEY, {
      id: '1',
      nik: '153720',
      name: "IZZATUL MU'AFIROH",
      role: 'RQC',
      building: 'Bottom 1',
      area: 'Stockfit',
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('1 mesin hari ini')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Checklist hari ini' })).toBeTruthy();
    expect(screen.getByText('Bottom 1 · Cell 01')).toBeTruthy();
    const switcher = screen.getByRole('group', { name: 'Pilih checklist aktif' });
    const stockfitTab = Array.from(switcher.querySelectorAll('button')).find(
      (btn) => btn.textContent === 'RQC Bottom – Stockfit',
    );
    fireEvent.click(stockfitTab!);
    expect(screen.getByText('Bottom 1 · Cell 02')).toBeTruthy();

    const mdTab = Array.from(switcher.querySelectorAll('button')).find(
      (btn) => btn.textContent === 'MD Calibration',
    );
    expect(mdTab).toBeTruthy();
    fireEvent.click(mdTab!);
    expect(screen.getByText('Bottom 1 · Hot Press · Cell 01')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Lanjutkan kalibrasi' })).toBeTruthy();
    expect(screen.getAllByText('Sedang diisi').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('Belum dimulai')).toBeTruthy();
  });
});
