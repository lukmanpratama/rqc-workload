import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  apiUrl: vi.fn((path: string) => path),
  errorMessage: vi.fn((error: unknown) => String(error)),
}));

vi.mock('@/lib/api-client', () => api);

import { MdCalibrationReportPage } from './md-calibration-report-page';

const row = {
  id: 'session-1',
  date: '2026-12-17',
  scannedAt: '2026-12-17T01:30:00.000Z',
  serialNumber: 'SN-001',
  qrCode: 'SN-001',
  typeMesin: 'MD-01',
  areaCalibration: 'Assembly',
  factory: 'Factory 3',
  cell: '10',
  building: 'PWJ',
  rqcNik: '123',
  rqcName: 'RQC Test',
  status: 'IN_PROGRESS' as const,
  completedSlots: 1,
  totalSlots: 10,
  summary: {
    acrylic: { pass: 1, fail: 0, filled: 1 },
    ferrous: { pass: 0, fail: 1, filled: 1 },
    ferrousAcrylic: { pass: 1, fail: 0, filled: 1 },
    nonFerrous: { pass: 1, fail: 0, filled: 1 },
    conditionalMachine: { pass: 0, fail: 1, filled: 1 },
  },
  slots: [
    {
      id: 'slot-1',
      number: 1,
      startTime: '07:00',
      endTime: '08:00',
      status: 'SUBMITTED' as const,
      acrylic: 'PASS' as const,
      ferrous: 'FAIL' as const,
      ferrousAcrylic: 'PASS' as const,
      nonFerrous: 'PASS' as const,
      conditionalMachine: 'NOT_OK' as const,
      remarks: 'Temuan metal',
      photos: ['photo-1'],
    },
  ],
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  api.apiRequest.mockImplementation(async (endpoint: string) => {
    if (endpoint.startsWith('/admin/md-calibrations/options')) {
      return {
        data: {
          machines: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              serialNumber: 'SN-001',
              typeMesin: 'MD-01',
              factory: 'Factory 3',
              cell: '10',
            },
          ],
          users: [
            {
              id: '22222222-2222-4222-8222-222222222222',
              nik: '123',
              name: 'RQC Test',
            },
          ],
        },
      };
    }
    if (endpoint.startsWith('/admin/md-calibrations/slots/')) {
      return { data: row };
    }
    return {
      data: [row],
      meta: { page: 1, limit: 25, total: 1, totalPages: 1 },
    };
  });
  render(
    <QueryClientProvider client={client}>
      <MdCalibrationReportPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  api.apiUrl.mockImplementation((path: string) => path);
});

describe('MD Calibration admin report', () => {
  it('shows 1 row per calibration date/machine and opens hourly details in Lihat modal', async () => {
    renderPage();

    expect(await screen.findByText('SN-001')).toBeTruthy();
    expect(screen.getByText('RQC Test')).toBeTruthy();
    expect(screen.getByText('1 / 10 jam')).toBeTruthy();
    expect(screen.getByText('1 FAIL')).toBeTruthy();
    expect(screen.getByText('1 NOT OK')).toBeTruthy();
    expect(screen.queryByText('07:00–08:00')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Lihat' }));
    expect(await screen.findByText(/Detail Kalibrasi · SN-001/)).toBeTruthy();
    expect(screen.getByText('07:00–08:00')).toBeTruthy();
    expect(screen.getByText('Temuan metal')).toBeTruthy();
    expect(screen.getByAltText('Foto checklist SN-001')).toBeTruthy();
    expect(api.apiUrl).toHaveBeenCalledWith('/admin/md-calibrations/photos/photo-1');
    fireEvent.click(screen.getByRole('button', { name: 'Tutup modal' }));

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'SUBMITTED' } });
    await waitFor(() =>
      expect(api.apiRequest).toHaveBeenLastCalledWith(
        expect.stringContaining('status=SUBMITTED'),
        expect.anything(),
      ),
    );
  });

  it('supports CRUD actions: create session, edit hourly slot, and delete session', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();
    expect(await screen.findByText('SN-001')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '+ Tambah' }));
    expect(await screen.findByText('Tambah Data Kalibrasi MD')).toBeTruthy();
    await waitFor(() =>
      expect(api.apiRequest).toHaveBeenCalledWith(
        '/admin/md-calibrations/options',
        expect.anything(),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() =>
      expect(api.apiRequest).toHaveBeenCalledWith(
        '/admin/md-calibrations',
        expect.objectContaining({ method: 'POST' }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ubah' }));
    expect(await screen.findByText(/Ubah Kalibrasi · SN-001/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /07:00–08:00/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Jam' }));
    await waitFor(() =>
      expect(api.apiRequest).toHaveBeenCalledWith(
        '/admin/md-calibrations/slots/slot-1',
        expect.objectContaining({ method: 'PATCH' }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tutup modal' }));

    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }));
    const confirmDialog = await screen.findByRole('dialog', { name: 'Konfirmasi hapus' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Hapus' }));
    await waitFor(() =>
      expect(api.apiRequest).toHaveBeenCalledWith('/admin/md-calibrations/session-1', {
        method: 'DELETE',
      }),
    );
  });
});
