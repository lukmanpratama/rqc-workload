import { BadRequestException } from '@nestjs/common';

import { decodeCsv, readCsv } from '../../database/seed/csv-reader.js';
import { readFirstSheet } from '../../database/seed/xlsx-reader.js';

function isXlsx(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

/** Membaca file CSV atau Excel (.xlsx) dan memetakan kolom header (UPPERCASE). */
export function parseTabular(
  file: Buffer | undefined,
  requiredColumns: string[],
): Record<string, string>[] {
  if (!file || file.length === 0) {
    throw new BadRequestException('Pilih file CSV atau Excel terlebih dahulu');
  }

  let rows: Record<string, string>[];
  if (isXlsx(file)) {
    const raw = readFirstSheet(file);
    const [header, ...body] = raw;
    if (!header) throw new BadRequestException('Sheet Excel kosong');
    const colToName = new Map<string, string>();
    for (const [col, title] of Object.entries(header)) {
      const normalized = title.trim().toUpperCase();
      if (normalized) colToName.set(col, normalized);
    }
    rows = body
      .map((row) => {
        const mapped: Record<string, string> = {};
        for (const [col, name] of colToName) {
          mapped[name] = (row[col] ?? '').trim();
        }
        return mapped;
      })
      .filter((row) => Object.values(row).some((val) => val !== ''));
  } else {
    rows = readCsv(decodeCsv(file)).map((row) => {
      const mapped: Record<string, string> = {};
      for (const [key, value] of Object.entries(row)) {
        mapped[key.trim().toUpperCase()] = value.trim();
      }
      return mapped;
    });
  }

  const first = rows[0] ?? {};
  const missing = requiredColumns.filter((column) => !(column.toUpperCase() in first));
  if (rows.length === 0 || missing.length > 0) {
    throw new BadRequestException(
      `File tidak sesuai. Kolom yang wajib ada: ${requiredColumns.join(', ')}`,
    );
  }

  return rows;
}
