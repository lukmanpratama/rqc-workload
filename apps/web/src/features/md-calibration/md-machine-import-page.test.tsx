import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const adminApiMocks = vi.hoisted(() => ({
  adminApi: {
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    importCsv: vi.fn(),
  },
  exportUrl: vi.fn(),
  useAdminAll: vi.fn(),
  useAdminMutation: vi.fn(),
  useAdminPage: vi.fn(),
}));

vi.mock('../admin/admin-api', () => adminApiMocks);

import { MdMachineImportPage } from './md-machine-import-page';

const machines = [
  {
    id: 'machine-1',
    serialNumber: 'SN-002',
    qrCode: 'SN-002',
    typeMesin: 'MD-01',
    areaCalibration: 'Assembly',
    fileCertification: null,
    image: null,
    barcode: null,
    barcodeViewReport: null,
    factory: 'Factory 3',
    cell: '10',
    building: 'PWJ',
  },
  {
    id: 'machine-2',
    serialNumber: 'SN-001',
    qrCode: 'SN-001',
    typeMesin: 'MD-02',
    areaCalibration: 'Sewing',
    fileCertification: null,
    image: null,
    barcode: null,
    barcodeViewReport: null,
    factory: 'Factory 4',
    cell: '11',
    building: 'PWJ',
  },
];

function renderPage() {
  const client = new QueryClient();
  adminApiMocks.useAdminAll.mockReturnValue({
    data: machines,
    isPending: false,
    error: null,
  });
  adminApiMocks.useAdminPage.mockReturnValue({
    data: { items: machines },
    isPending: false,
    error: null,
  });
  adminApiMocks.useAdminMutation.mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    error: null,
  });

  render(
    <QueryClientProvider client={client}>
      <MdMachineImportPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MD machine admin table', () => {
  it('offers create, view, edit, delete, checkbox, filter, and sort controls', () => {
    renderPage();

    expect(screen.getByRole('button', { name: '+ Tambah' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Lihat' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Ubah' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Hapus' })).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: 'Pilih semua pada halaman' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Pilih SN-001' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filter Factory' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Urutkan berdasarkan Serial Number' })).toBeTruthy();

    const qrHeaders = screen.getAllByRole('button', { name: 'Filter QR Code' });
    expect(qrHeaders).toHaveLength(1);
    expect(screen.queryByText('QR Code View')).toBeNull();
  });

  it('sorts the machine rows and enables bulk delete after checkbox selection', () => {
    renderPage();
    const table = screen.getByRole('table');

    fireEvent.click(screen.getByRole('button', { name: 'Urutkan berdasarkan Serial Number' }));
    const rows = within(table).getAllByRole('row');
    expect(rows[1]?.textContent).toContain('SN-001');
    expect(rows[2]?.textContent).toContain('SN-002');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Pilih SN-001' }));
    expect(screen.getByRole('button', { name: 'Hapus dipilih (1)' })).toBeTruthy();
  });
});
