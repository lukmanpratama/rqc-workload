import { defectAreaOf, poCellCode } from '@rqc/shared';
import { describe, expect, it } from 'vitest';

import { combineResults, type IssueInput, itemIssues, remarksAllowed } from './item-issues.js';

const item = (patch: Partial<IssueInput>): IssueInput => ({
  type: 'STANDARD',
  result: 'OK',
  remarks: '',
  findings: [],
  ...patch,
});

const completeFinding = { defectName: 'Scratch', qty: 2, photos: ['p'] };

describe('itemIssues', () => {
  it('OK dan NA tidak membutuhkan remarks', () => {
    expect(itemIssues(item({}))).toEqual([]);
    expect(itemIssues(item({ result: 'NA' }))).toEqual([]);
    expect(itemIssues(item({ type: 'VALIDATION', result: 'NA' }))).toEqual([]);
  });

  it('NOT OK pada point standar wajib remarks, tanpa defect', () => {
    expect(itemIssues(item({ result: 'NOT_OK', remarks: '  ' }))).toEqual(['Remarks wajib diisi']);
    expect(itemIssues(item({ result: 'NOT_OK', remarks: 'x' }))).toEqual([]);
  });

  it('NOT OK pada point validasi wajib defect lengkap dengan foto, tanpa remarks', () => {
    const base = { type: 'VALIDATION', result: 'NOT_OK' } as const;

    expect(itemIssues(item(base))).toEqual(['Tambahkan minimal satu Defect Finding']);
    expect(itemIssues(item({ ...base, findings: [{ ...completeFinding, photos: [] }] }))).toEqual([
      'Defect 1: lengkapi Foto',
    ]);
    expect(itemIssues(item({ ...base, findings: [completeFinding] }))).toEqual([]);
  });
});

describe('sub-point', () => {
  it('hasil point dihitung dari semua sub-point', () => {
    expect(combineResults(['OK', null])).toBeNull();
    expect(combineResults(['OK', 'NA'])).toBe('OK');
    expect(combineResults(['OK', 'NOT_OK', 'NA'])).toBe('NOT_OK');
    expect(combineResults(['NA', 'NA'])).toBe('NA');
  });

  it('meminta sub-point yang belum dipilih', () => {
    expect(itemIssues(item({ result: null, detailResults: ['OK', null, null] }))).toEqual([
      'Pilih hasil untuk 2 sub-point',
    ]);
  });
});

describe('remarksAllowed', () => {
  it('hanya untuk NOT OK pada point standar', () => {
    expect(remarksAllowed('STANDARD', 'NOT_OK')).toBe(true);
    expect(remarksAllowed('STANDARD', 'OK')).toBe(false);
    expect(remarksAllowed('STANDARD', 'NA')).toBe(false);
    expect(remarksAllowed('VALIDATION', 'NOT_OK')).toBe(false);
    expect(remarksAllowed('VALIDATION', 'OK')).toBe(false);
  });
});

describe('pemetaan master', () => {
  it('kode Cell mengikuti master PO', () => {
    expect(poCellCode('Factory 2', 14)).toBe('F2-14');
  });

  it.each([
    ['Proses Cutting', 'Cutting'],
    ['Proses Sewing', 'Sewing'],
    ['Area Assembling', 'Assembly'],
    ['Morning Briefing', null],
  ])('area %s memakai defect %s', (area, expected) => {
    expect(defectAreaOf(area)).toBe(expected);
  });
});
