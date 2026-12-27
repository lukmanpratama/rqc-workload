import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  errorMessage: vi.fn((error: unknown) => String(error)),
}));

const calibrationApi = vi.hoisted(() => ({
  history: vi.fn(),
}));

vi.mock('@/lib/api-client', () => api);
vi.mock('@/features/md-calibration/md-calibration-api', () => ({
  mdCalibrationApi: calibrationApi,
}));

import { ME_KEY } from '@/features/auth/use-auth';

import { HistoryPage } from './history-page';

function renderHistory() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(ME_KEY, {
    id: 'user-1',
    nik: '123',
    name: 'RQC Test',
    role: 'RQC',
  });

  api.apiRequest.mockResolvedValue({
    data: [
      {
        id: 'checklist-1',
        date: '2026-12-17',
        checklistType: 'BOTTOM_HOTPRESS',
        status: 'DRAFT',
        submittedAt: null,
        totalPoints: 49,
        completedPoints: 3,
        notOkPoints: 0,
        cells: [
          {
            id: 'cell-1',
            factoryName: 'Factory 1',
            cellNumber: 1,
            submittedAt: null,
            totalPoints: 49,
            completedPoints: 3,
            notOkPoints: 0,
          },
        ],
      },
    ],
    meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
  });

  calibrationApi.history.mockResolvedValue({
    data: [
      {
        id: 'session-1',
        date: '2026-12-17',
        scannedAt: '2026-12-17T01:00:00.000Z',
        status: 'IN_PROGRESS',
        totalPoints: 50,
        completedPoints: 5,
        notOkPoints: 0,
        machine: {
          id: 'machine-1',
          serialNumber: 'SN-001',
          qrCode: 'SN-001',
          typeMesin: 'MD-01',
          areaCalibration: null,
          fileCertification: null,
          image: null,
          barcode: null,
          barcodeViewReport: null,
          factory: 'Factory 1',
          cell: '01',
          building: null,
        },
        session: {
          id: 'session-1',
          date: '2026-12-17',
          slots: [
            {
              id: 'slot-1',
              number: 1,
              startTime: '07:00',
              endTime: '08:00',
              status: 'SUBMITTED',
              acrylic: 'PASS',
              ferrous: 'PASS',
              ferrousAcrylic: 'PASS',
              nonFerrous: 'PASS',
              conditionalMachine: 'OK',
              remarks: '',
              photos: [],
            },
          ],
        },
      },
    ],
    meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
  });

  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('HistoryPage per-report to per-cell flow', () => {
  it('shows report summary first and reveals per-cell history when clicked', async () => {
    renderHistory();

    expect(await screen.findByText(/1 Cell · 3 \/ 49 point/)).toBeTruthy();
    expect(screen.queryByText(/Factory 1 · Cell 01/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /17 Desember 2026/ }));

    const cellLink = await screen.findByRole('link', { name: /Factory 1 · Cell 01/ });
    expect(cellLink.getAttribute('href')).toBe('/history/checklist-1?cell=cell-1');
  });

  it('switches to MD Calibration report and expands per-machine calibration history', async () => {
    renderHistory();
    await screen.findByText(/1 Cell · 3 \/ 49 point/);

    fireEvent.click(screen.getByRole('button', { name: 'MD Calibration' }));

    expect(await screen.findByText(/1 Mesin · 5 \/ 50 point/)).toBeTruthy();
    expect(screen.queryByText(/SN-001/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /17 Desember 2026/ }));
    expect(await screen.findByText(/SN-001 · Factory 1/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /SN-001 · Factory 1/ }));
    expect(await screen.findByText(/07:00–08:00 · 5 \/ 5 point/)).toBeTruthy();
  });
});
