import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DefectNamePicker } from './defect-name-picker';
import { workloadKeys } from './workload-api';

const DEFECTS = [
  { area: 'Cutting', name: 'Uneven Cutting', description: 'Hasil potongan tidak rata.' },
  { area: 'Cutting', name: 'Oversize Cutting', description: 'Potongan lebih besar dari standar.' },
  { area: 'Sewing', name: 'Skip Stitch', description: 'Jahitan terlewat.' },
];

let onChange: ReturnType<typeof vi.fn<(name: string) => void>>;

function renderPicker(value = '') {
  const client = new QueryClient();
  client.setQueryData(workloadKeys.defects, DEFECTS);
  render(
    <QueryClientProvider client={client}>
      <DefectNamePicker
        area="Proses Cutting"
        value={value}
        readOnly={false}
        disabled={false}
        onChange={onChange}
      />
    </QueryClientProvider>,
  );
  return screen.getByRole('combobox', { name: /Defect Name/ });
}

beforeEach(() => {
  onChange = vi.fn();
});
afterEach(cleanup);

describe('DefectNamePicker', () => {
  it('menampilkan deskripsi dan hanya defect area point', () => {
    fireEvent.focus(renderPicker());

    expect(screen.getByText('Hasil potongan tidak rata.')).toBeTruthy();
    expect(screen.queryByText('Skip Stitch')).toBeNull();
  });

  it('mencari dari deskripsi bahasa Indonesia', () => {
    const input = renderPicker();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'lebih besar' } });

    expect(screen.getByText('Oversize Cutting')).toBeTruthy();
    expect(screen.queryByText('Uneven Cutting')).toBeNull();
  });

  it('bisa menambah defect yang belum ada di master', () => {
    const input = renderPicker();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'Noda Lem' } });
    fireEvent.mouseDown(screen.getByText(/Tambah defect baru/));

    expect(onChange).toHaveBeenCalledWith('Noda Lem');
  });

  it('memberi tanda pada defect di luar master', () => {
    renderPicker('Noda Lem');

    expect(screen.getByText('Defect baru, belum ada di master defect.')).toBeTruthy();
  });
});
