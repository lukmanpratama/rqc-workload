import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  lookup: vi.fn(),
  createSession: vi.fn(),
  startSlot: vi.fn(),
  submitSlot: vi.fn(),
  addPhoto: vi.fn(),
}));

vi.mock('./md-calibration-api', () => ({ mdCalibrationApi: api }));

import { MdCalibrationPage } from './md-calibration-page';

const machine = {
  id: 'machine-1',
  serialNumber: 'SN-001',
  qrCode: 'SN-001',
  typeMesin: 'MD-01',
  areaCalibration: null,
  fileCertification: null,
  image: null,
  barcode: null,
  barcodeViewReport: null,
  factory: null,
  cell: null,
  building: null,
};

function session(status: 'NOT_STARTED' | 'IN_PROGRESS') {
  return {
    id: 'session-1',
    date: '2026-12-17',
    slots: [
      {
        id: 'slot-1',
        number: 1,
        startTime: '07:00',
        endTime: '08:00',
        status,
        acrylic: null,
        ferrous: null,
        ferrousAcrylic: null,
        nonFerrous: null,
        conditionalMachine: null,
        remarks: '',
        photos: [],
      },
    ],
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MdCalibrationPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MD Calibration schedule', () => {
  it('creates the daily schedule and starts a checklist when its hour is selected', async () => {
    api.lookup.mockResolvedValue({ machine, session: null });
    api.createSession.mockResolvedValue(session('NOT_STARTED'));
    api.startSlot.mockResolvedValue(session('IN_PROGRESS'));

    renderPage();
    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: machine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(await screen.findByText(/17 Desember 2026/)).toBeTruthy();
    expect(api.createSession).toHaveBeenCalledWith(machine.id);
    expect(screen.queryByText('Mulai kalibrasi')).toBeNull();
    expect(screen.queryByText('Mulai Kalibrasi Hari Ini')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /07:00 – 08:00/ }));
    await waitFor(() => expect(api.startSlot).toHaveBeenCalledWith('slot-1'));
    expect(await screen.findByText(/CONDITIONAL MACHINE/)).toBeTruthy();
  });

  it('shows remarks and photo upload only for Conditional Machine NOT OK', async () => {
    api.lookup.mockResolvedValue({ machine, session: session('IN_PROGRESS') });
    renderPage();
    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: machine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(await screen.findByText(/17 Desember 2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /07:00 – 08:00/ }));
    fireEvent.click(screen.getByRole('button', { name: 'NOT OK' }));

    expect(screen.getByRole('textbox', { name: /Remarks/ })).toBeTruthy();
    expect(screen.getByText('Foto checklist (opsional)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('textbox', { name: /Remarks/ })).toBeNull();
    expect(screen.queryByText('Foto checklist (opsional)')).toBeNull();
  });

  it('adds another scanned machine as a selectable tab and removes the selected one', async () => {
    const secondMachine = {
      ...machine,
      id: 'machine-2',
      serialNumber: 'SN-002',
      qrCode: 'SN-002',
    };
    api.lookup
      .mockResolvedValueOnce({ machine, session: session('IN_PROGRESS') })
      .mockResolvedValueOnce({ machine: secondMachine, session: session('NOT_STARTED') });

    renderPage();
    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: machine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));
    expect(await screen.findByRole('button', { name: /SN-001/ })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: secondMachine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(await screen.findByRole('button', { name: /SN-002/ })).toBeTruthy();
    expect(screen.getByText('0 / 2 Mesin selesai')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hapus Mesin' }));
    expect(screen.queryByRole('button', { name: /SN-002/ })).toBeNull();
    expect(screen.getByText('0 / 1 Mesin selesai')).toBeTruthy();
  });
});
