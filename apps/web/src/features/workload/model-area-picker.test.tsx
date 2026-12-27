import type { CellCheckDto } from '@rqc/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  updateCell: vi.fn(async () => ({ data: {} })),
}));

vi.mock('./workload-api', () => ({
  workloadApi: { updateCell: api.updateCell },
  useModelOptions: () => ({
    data: [
      { model: 'ADIDAS SWITCH MOVE U' },
      { model: 'ADIZERO BK' },
    ],
    isPending: false,
    error: null,
  }),
  useChecklistMutation: <TInput,>(request: (input: TInput) => Promise<unknown>) => ({
    mutate: (input: TInput) => void request(input),
    isPending: false,
    error: null,
  }),
}));

import { ModelAreaPicker, sortAreas } from './model-area-picker';

const ALL_AREAS = [
  'Area Assembling',
  'Area Assembling / Sewing',
  'Proses Sewing',
  'Proses Cutting',
];

function makeCell(areaModels: Record<string, string> = {}): CellCheckDto {
  return {
    id: 'cell-1',
    factoryId: 1,
    factoryName: 'Factory 1',
    cellNumber: 1,
    poNumber: '',
    article: '',
    model: Object.values(areaModels).join(', '),
    areaModels,
    destination: '',
    submittedAt: null,
    blocks: [],
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ModelAreaPicker', () => {
  it('sorts areas in order: Cutting, Sewing, Assembling, Assembling / Sewing', () => {
    expect(sortAreas(ALL_AREAS)).toEqual([
      'Proses Cutting',
      'Proses Sewing',
      'Area Assembling',
      'Area Assembling / Sewing',
    ]);
  });

  it('picks a model first, then allows selecting multiple ordered areas', () => {
    render(<ModelAreaPicker cell={makeCell()} areas={ALL_AREAS} readOnly={false} />);

    fireEvent.focus(screen.getByRole('combobox', { name: 'Pilih Model' }));
    fireEvent.mouseDown(screen.getByRole('option', { name: 'ADIDAS SWITCH MOVE U' }));

    expect(screen.getByText('ADIDAS SWITCH MOVE U')).toBeTruthy();

    const group = screen.getByRole('group', { name: 'Area untuk ADIDAS SWITCH MOVE U' });
    const buttons = Array.from(group.querySelectorAll('button')).map((b) => b.textContent);
    expect(buttons).toEqual([
      'Proses Cutting',
      'Proses Sewing',
      'Area Assembling',
      'Area Assembling / Sewing',
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Proses Cutting' }));
    expect(api.updateCell).toHaveBeenCalledWith('cell-1', {
      area: 'Proses Cutting',
      models: ['ADIDAS SWITCH MOVE U'],
    });
  });

  it('allows adding a second model and selecting areas for it', () => {
    render(
      <ModelAreaPicker
        cell={makeCell({
          'Proses Cutting': 'ADIDAS SWITCH MOVE U',
          'Proses Sewing': 'ADIDAS SWITCH MOVE U',
        })}
        areas={ALL_AREAS}
        readOnly={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tambah Model' }));
    fireEvent.focus(screen.getByRole('combobox', { name: 'Pilih Model' }));
    fireEvent.mouseDown(screen.getByRole('option', { name: 'ADIZERO BK' }));

    const group = screen.getByRole('group', { name: 'Area untuk ADIZERO BK' });
    const draftAreaLabels = Array.from(group.querySelectorAll('button')).map((b) => b.textContent);
    expect(draftAreaLabels).toEqual(['Area Assembling', 'Area Assembling / Sewing']);
    const assemblingButton = Array.from(group.querySelectorAll('button')).find(
      (b) => b.textContent === 'Area Assembling',
    );
    expect(assemblingButton).toBeTruthy();
    fireEvent.click(assemblingButton!);

    expect(api.updateCell).toHaveBeenCalledWith('cell-1', {
      area: 'Area Assembling',
      models: ['ADIZERO BK'],
    });
  });

  it('removes a model from all its assigned areas', () => {
    render(
      <ModelAreaPicker
        cell={makeCell({
          'Proses Cutting': 'ADIDAS SWITCH MOVE U, ADIZERO BK',
          'Proses Sewing': 'ADIDAS SWITCH MOVE U',
        })}
        areas={ALL_AREAS}
        readOnly={false}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Hapus Model ADIDAS SWITCH MOVE U' }));

    expect(api.updateCell).toHaveBeenCalledWith('cell-1', {
      area: 'Proses Cutting',
      models: ['ADIZERO BK'],
    });
  });
});
