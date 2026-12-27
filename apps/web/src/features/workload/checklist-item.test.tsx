import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import type { ActivityType, ChecklistItemDto } from '@rqc/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChecklistItem } from './checklist-item';

function renderItem(
  type: ActivityType,
  result: ChecklistItemDto['result'],
  details: string[] = [],
) {
  const item: ChecklistItemDto = {
    id: 'item-1',
    number: 1,
    title: 'Point uji',
    details,
    detailResults: details.map(() => null),
    type,
    result,
    remarks: '',
    supervisor: '',
    photos: [],
    findings: [{ id: 'f-1', defectName: '', qty: null, photos: [] }],
    issues: [],
  };

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ul>
        <ChecklistItem item={item} area="Proses Cutting" readOnly={false} />
      </ul>
    </QueryClientProvider>,
  );
}

// Daftar defect dimuat dari API; di test cukup daftar kosong.
vi.stubGlobal(
  'fetch',
  vi.fn(async () => Response.json({ success: true, message: '', data: [], meta: null })),
);

afterEach(cleanup);

describe('ChecklistItem', () => {
  it('semua point memakai Follow SOP', () => {
    renderItem('VALIDATION', null);

    expect(screen.getByText('Follow SOP')).toBeTruthy();
  });

  it('setiap sub-point punya OK / NOT OK / NA sendiri', () => {
    renderItem('STANDARD', null, ['Cutting board diputar', 'Permukaan rata']);

    expect(screen.getAllByRole('group')).toHaveLength(2);
    expect(screen.getByRole('group', { name: 'Follow SOP: Permukaan rata' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Follow SOP: Point uji' })).toBeNull();
  });

  it('NOT OK validasi: form defect dan foto, tanpa remarks dan description', () => {
    renderItem('VALIDATION', 'NOT_OK');

    expect(screen.getByText('Defect Finding')).toBeTruthy();
    expect(screen.getByText('Defect Photo').textContent).toBe('Defect Photo');
    expect(screen.getByLabelText('Upload Photo')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: /Defect Name/ })).toBeTruthy();
    expect(screen.queryByLabelText(/Remarks/)).toBeNull();
    expect(screen.queryByText(/Description/)).toBeNull();
  });

  it.each(['STANDARD', 'VALIDATION'] as const)('NA pada %s tanpa remarks', (type) => {
    renderItem(type, 'NA');

    expect(screen.queryByLabelText(/Remarks/)).toBeNull();
  });

  it('NOT OK standar: remarks wajib dan pengawas di bawahnya, tanpa defect', () => {
    renderItem('STANDARD', 'NOT_OK');

    expect(screen.getByLabelText(/^Remarks/).closest('div')?.textContent).toContain('*');
    expect(screen.getByLabelText(/^Pengawas/)).toBeTruthy();
    expect(screen.getByText('Foto checklist (opsional)')).toBeTruthy();
    expect(screen.getByLabelText('Upload Foto')).toBeTruthy();
    expect(screen.queryByText('Defect Finding')).toBeNull();
  });

  it.each([
    ['STANDARD', 'OK'],
    ['VALIDATION', 'OK'],
    ['STANDARD', null],
  ] as const)('%s hasil %s: tanpa remarks', (type, result) => {
    renderItem(type, result);

    expect(screen.queryByLabelText(/Remarks/)).toBeNull();
    expect(screen.queryByText('Defect Finding')).toBeNull();
    expect(screen.queryByText('Foto checklist (opsional)')).toBeNull();
  });
});
