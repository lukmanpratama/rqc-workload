import type { CellCheckDto } from '@rqc/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  mutate: vi.fn(),
  updateCell: vi.fn(),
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
  useChecklistMutation: () => ({
    mutate: api.mutate,
    isPending: false,
    error: null,
  }),
}));

import { PoPicker } from './po-picker';

function makeCell(model: string, areaModels: Record<string, string> = {}): CellCheckDto {
  return {
    id: 'cell-1',
    factoryId: 1,
    factoryName: 'Factory 1',
    cellNumber: 1,
    poNumber: '',
    article: '',
    model,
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

describe('PoPicker multi-model selection', () => {
  it('adds another model to existing selection and allows removing individual models', () => {
    render(<PoPicker cell={makeCell('ADIDAS SWITCH MOVE U')} readOnly={false} />);

    expect(screen.getByText('ADIDAS SWITCH MOVE U')).toBeTruthy();

    fireEvent.focus(screen.getByRole('combobox', { name: 'Model' }));
    fireEvent.mouseDown(screen.getByRole('option', { name: 'ADIZERO BK' }));
    expect(api.mutate).toHaveBeenCalledWith(['ADIDAS SWITCH MOVE U', 'ADIZERO BK']);

    fireEvent.click(screen.getByRole('button', { name: 'Hapus Model ADIDAS SWITCH MOVE U' }));
    expect(api.mutate).toHaveBeenLastCalledWith([]);
  });

  it('toggles off an already selected model from the dropdown', () => {
    render(<PoPicker cell={makeCell('ADIDAS SWITCH MOVE U, ADIZERO BK')} readOnly={false} />);

    fireEvent.focus(screen.getByRole('combobox', { name: 'Model' }));
    fireEvent.mouseDown(screen.getByRole('option', { name: /ADIZERO BK/ }));
    expect(api.mutate).toHaveBeenCalledWith(['ADIDAS SWITCH MOVE U']);
  });

  it('shows area-scoped label and reads areaModels when area is provided', () => {
    render(
      <PoPicker
        cell={makeCell('ADIDAS SWITCH MOVE U', { 'Proses Cutting': 'ADIDAS SWITCH MOVE U' })}
        area="Proses Cutting"
        readOnly={false}
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Model · Proses Cutting' })).toBeTruthy();
    expect(screen.getByText('ADIDAS SWITCH MOVE U')).toBeTruthy();
  });
});
