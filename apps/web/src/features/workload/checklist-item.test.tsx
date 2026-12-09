import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import type { ActivityType, ChecklistItemDto } from '@rqc/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { ChecklistItem } from './checklist-item';

function renderItem(type: ActivityType, result: ChecklistItemDto['result']) {
  const item: ChecklistItemDto = {
    id: 'item-1',
    number: 1,
    title: 'Point uji',
    details: [],
    type,
    result,
    remarks: '',
    findings: [{ id: 'f-1', defectName: '', qty: null, description: '', photos: [] }],
    issues: [],
  };

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ul>
        <ChecklistItem item={item} readOnly={false} />
      </ul>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe('ChecklistItem', () => {
  it('menampilkan form defect dan foto pada Validation SOP yang NOT OK', () => {
    renderItem('VALIDATION', 'NOT_OK');

    expect(screen.getByText('Validation SOP')).toBeTruthy();
    expect(screen.getByText('Defect Finding')).toBeTruthy();
    expect(screen.getByLabelText('Upload Photo')).toBeTruthy();
  });

  it.each([
    ['STANDARD', 'NOT_OK'],
    ['VALIDATION', 'OK'],
    ['VALIDATION', 'NA'],
  ] as const)('tidak menampilkan form defect pada %s hasil %s', (type, result) => {
    renderItem(type, result);

    expect(screen.queryByText('Defect Finding')).toBeNull();
    expect(screen.queryByLabelText('Upload Photo')).toBeNull();
  });
});
