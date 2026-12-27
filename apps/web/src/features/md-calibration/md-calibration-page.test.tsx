import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  listToday: vi.fn(),
  lookup: vi.fn(),
  createSession: vi.fn(),
  deleteSession: vi.fn(),
  startSlot: vi.fn(),
  saveSlotDraft: vi.fn(),
  submitSlot: vi.fn(),
  addPhoto: vi.fn(),
}));

vi.mock('./md-calibration-api', () => ({ mdCalibrationApi: api }));
vi.mock('./qr-scanner', () => ({
  QrScanner: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="qr-scanner">
      <button type="button" onClick={onClose}>Tutup pemindai</button>
    </div>
  ),
}));

import { MdCalibrationPage } from './md-calibration-page';

const machine = {
  id: 'machine-1',
  serialNumber: 'SN-001',
  qrCode: 'SN-001',
  typeMesin: 'MD-01',
  areaCalibration: 'Assembly',
  fileCertification: null,
  image: null,
  barcode: null,
  barcodeViewReport: null,
  factory: 'Factory 1',
  cell: 'Cell 01',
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
  if (!api.listToday.getMockImplementation()) api.listToday.mockResolvedValue([]);
  if (!api.saveSlotDraft.getMockImplementation()) {
    api.saveSlotDraft.mockResolvedValue(session('IN_PROGRESS'));
  }
  render(
    <QueryClientProvider client={client}>
      <MdCalibrationPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('MD Calibration schedule', () => {
  it('restores scanned machines and their saved calibration schedule on page entry', async () => {
    api.listToday.mockResolvedValue([{ machine, session: session('IN_PROGRESS') }]);

    renderPage();

    expect(
      await screen.findByRole('button', { name: /Factory 1 · Assembly · Cell 01/ }),
    ).toBeTruthy();
    expect(await screen.findByText(/17 Desember 2026/)).toBeTruthy();
    expect(api.listToday).toHaveBeenCalledOnce();
  });

  it('keeps NOT_STARTED until a point button is clicked, removes Simpan checklist, and sums daily points', async () => {
    const twoSlotSession = {
      id: 'session-1',
      date: '2026-12-17',
      slots: [
        session('NOT_STARTED').slots[0]!,
        {
          ...session('NOT_STARTED').slots[0]!,
          id: 'slot-2',
          number: 2,
          startTime: '08:00',
          endTime: '09:00',
        },
      ],
    };
    api.lookup.mockResolvedValue({ machine, session: null });
    api.createSession.mockResolvedValue(twoSlotSession);

    renderPage();
    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: machine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(await screen.findByText(/17 Desember 2026/)).toBeTruthy();
    expect(api.createSession).toHaveBeenCalledWith(machine.id);
    expect(screen.getByText('0 / 10 point')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /07:00 – 08:00/ }));
    expect(api.startSlot).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Simpan checklist' })).toBeNull();
    expect(screen.getAllByText('Belum dimulai')).toHaveLength(2);
    expect(await screen.findByText(/CONDITIONAL MACHINE/)).toBeTruthy();

    const passButtons = screen.getAllByRole('button', { name: 'PASS' });
    fireEvent.click(passButtons[0]!);

    expect(screen.getByText('1 / 10 point')).toBeTruthy();
    expect(screen.getByText('1 / 5 point')).toBeTruthy();
    expect(screen.getByText('In Progress')).toBeTruthy();
    await waitFor(() =>
      expect(api.saveSlotDraft).toHaveBeenCalledWith('slot-1', { acrylic: 'PASS' }),
    );
  });

  it('shows remarks and photo upload only for Conditional Machine NOT OK', async () => {
    api.lookup.mockResolvedValue({ machine, session: session('IN_PROGRESS') });
    api.saveSlotDraft.mockImplementation(async () => session('IN_PROGRESS'));
    renderPage();
    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: machine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(await screen.findByText(/17 Desember 2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /07:00 – 08:00/ }));
    fireEvent.click(screen.getByRole('button', { name: 'NOT OK' }));

    const remarks = screen.getByRole('textbox', { name: /Remarks/ });
    expect(remarks.className.split(' ')).toContain('text-base');
    expect(screen.getByText('Foto checklist (opsional)')).toBeTruthy();
    await waitFor(() =>
      expect(api.saveSlotDraft).toHaveBeenCalledWith('slot-1', {
        conditionalMachine: 'NOT_OK',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('textbox', { name: /Remarks/ })).toBeNull();
    expect(screen.queryByText('Foto checklist (opsional)')).toBeNull();
  });

  it('updates live progress ring count and persists draft answers on each point click', async () => {
    const updatedSession = {
      ...session('IN_PROGRESS'),
      slots: [
        {
          ...session('IN_PROGRESS').slots[0]!,
          acrylic: 'PASS' as const,
        },
      ],
    };
    api.lookup.mockResolvedValue({ machine, session: session('IN_PROGRESS') });
    api.saveSlotDraft.mockResolvedValue(updatedSession);

    renderPage();
    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: machine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(await screen.findByText(/17 Desember 2026/)).toBeTruthy();
    expect(screen.getAllByText('0 / 5 point')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /07:00 – 08:00/ }));
    const passButtons = screen.getAllByRole('button', { name: 'PASS' });
    fireEvent.click(passButtons[0]!);

    expect(screen.getAllByText('1 / 5 point')).toHaveLength(2);
    await waitFor(() =>
      expect(api.saveSlotDraft).toHaveBeenCalledWith('slot-1', { acrylic: 'PASS' }),
    );
  });

  it('adds another scanned machine as a selectable tab and removes the selected one', async () => {
    const secondMachine = {
      ...machine,
      id: 'machine-2',
      serialNumber: 'SN-002',
      qrCode: 'SN-002',
      factory: 'Factory 2',
      areaCalibration: 'Sewing',
      cell: 'Cell 02',
    };
    api.deleteSession.mockResolvedValue({ id: 'session-1' });
    api.lookup
      .mockResolvedValueOnce({ machine, session: session('IN_PROGRESS') })
      .mockResolvedValueOnce({ machine: secondMachine, session: session('NOT_STARTED') });

    renderPage();
    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: machine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));
    expect(
      await screen.findByRole('button', { name: /Factory 1 · Assembly · Cell 01/ }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '+ Scan Mesin' }));
    const scanner = await screen.findByTestId('qr-scanner');
    const machineHeading = screen.getByRole('heading', { name: 'Informasi Mesin' });
    expect(
      scanner.compareDocumentPosition(machineHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Serial number mesin'), {
      target: { value: secondMachine.serialNumber },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cari' }));

    expect(
      await screen.findByRole('button', { name: /Factory 2 · Sewing · Cell 02/ }),
    ).toBeTruthy();
    expect(screen.getByText('0 / 2 Mesin selesai')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hapus Mesin' }));
    await waitFor(() => expect(api.deleteSession).toHaveBeenCalledWith('session-1'));
    expect(screen.queryByRole('button', { name: /Factory 2 · Sewing · Cell 02/ })).toBeNull();
    expect(screen.getByText('0 / 1 Mesin selesai')).toBeTruthy();
  });
});
