import { describe, expect, it } from 'vitest';

import { type IssueInput, itemIssues } from './item-issues.js';

const item = (patch: Partial<IssueInput>): IssueInput => ({
  type: 'STANDARD',
  result: 'OK',
  remarks: '',
  findings: [],
  ...patch,
});

const completeFinding = { defectName: 'Scratch', qty: 2, description: 'Baret', photos: ['p'] };

describe('itemIssues', () => {
  it('OK tidak membutuhkan remarks', () => {
    expect(itemIssues(item({}))).toEqual([]);
    expect(itemIssues(item({ type: 'VALIDATION' }))).toEqual([]);
  });

  it('NOT OK dan NA wajib remarks', () => {
    expect(itemIssues(item({ result: 'NA' }))).toEqual(['Remarks wajib diisi']);
    expect(itemIssues(item({ result: 'NOT_OK', remarks: '  ' }))).toEqual(['Remarks wajib diisi']);
  });

  it('Standard SOP NOT OK tidak pernah meminta defect', () => {
    expect(itemIssues(item({ result: 'NOT_OK', remarks: 'x' }))).toEqual([]);
  });

  it('Validation SOP NOT OK wajib defect lengkap dengan foto', () => {
    const base = { type: 'VALIDATION', result: 'NOT_OK', remarks: 'x' } as const;

    expect(itemIssues(item(base))).toEqual(['Tambahkan minimal satu Defect Finding']);
    expect(itemIssues(item({ ...base, findings: [{ ...completeFinding, photos: [] }] }))).toEqual([
      'Defect 1: lengkapi Foto',
    ]);
    expect(itemIssues(item({ ...base, findings: [completeFinding] }))).toEqual([]);
  });
});
