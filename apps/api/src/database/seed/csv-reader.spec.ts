import { describe, expect, it } from 'vitest';

import { decodeCsv, readCsv } from './csv-reader.js';

describe('readCsv', () => {
  it('mendeteksi pemisah titik koma dan memakai header huruf besar', () => {
    expect(readCsv('PO;Artikel\n0901;JQ0669\n')).toEqual([{ PO: '0901', ARTIKEL: 'JQ0669' }]);
  });

  it('membaca nilai berkutip yang berisi koma', () => {
    expect(readCsv('﻿Area,Deskripsi\r\nCutting,"Rata, tidak miring"\r\n')).toEqual([
      { AREA: 'Cutting', DESKRIPSI: 'Rata, tidak miring' },
    ]);
  });
});

describe('decodeCsv', () => {
  it('membaca Windows-1252 dan mengganti spasi tak-putus', () => {
    // "MEI BALLET" dengan 0xA0 di antaranya, tidak valid sebagai UTF-8.
    const bytes = Uint8Array.from([0x4d, 0x45, 0x49, 0xa0, 0x42]);
    expect(decodeCsv(bytes)).toBe('MEI B');
  });

  it('membiarkan UTF-8 yang valid', () => {
    expect(decodeCsv(new TextEncoder().encode('Café'))).toBe('Café');
  });
});
