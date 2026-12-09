// Import master dari CSV. Isi master lama diganti seluruhnya.
//   pnpm db:import-po "docs/po_master_import_template.csv"
//     kolom: PO, ARTIKEL, MODEL, DESTINATION, CELL, FACTORY (kolom lain diabaikan)
//   pnpm db:import-defects "docs/master_defect_rqc.csv"
//     kolom: Area, Defect Name, Deskripsi
// Checklist yang sudah terisi tidak berubah: nilainya disalin saat dipilih.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { defectMasters, poMasters } from './schema/index.js';
import { connect } from './seed/connect.js';
import { decodeCsv, readCsv } from './seed/csv-reader.js';

const BATCH = 1_000;
const [kind, file] = process.argv.slice(2);

if ((kind !== 'po' && kind !== 'defects') || !file) {
  console.error('Pemakaian: import-masters.js <po|defects> "<file.csv>"');
  process.exit(1);
}

const rows = readCsv(decodeCsv(await readFile(resolve(process.env.INIT_CWD ?? '.', file))));

function assertColumns(row: Record<string, string>, columns: string[]): void {
  const missing = columns.filter((column) => !(column in row));
  if (missing.length > 0) throw new Error(`Kolom ${missing.join(', ')} tidak ditemukan`);
}

const { pool, db } = connect();

try {
  if (kind === 'po') {
    assertColumns(rows[0] ?? {}, ['PO', 'ARTIKEL', 'MODEL', 'DESTINATION', 'CELL', 'FACTORY']);

    // Baris kembar (PO dan Article sama) cukup disimpan sekali.
    const unique = new Map<string, typeof poMasters.$inferInsert>();
    for (const row of rows) {
      const poNumber = row.PO!.slice(0, 30);
      const article = row.ARTIKEL!.slice(0, 30);
      if (!poNumber || !article) continue;
      const key = `${poNumber}|${article}`;
      if (unique.has(key)) continue;
      unique.set(key, {
        poNumber,
        article,
        model: row.MODEL!.slice(0, 100),
        destination: row.DESTINATION!.slice(0, 100),
        factoryCode: row.FACTORY!.slice(0, 10),
        cellCode: row.CELL!.slice(0, 20),
      });
    }

    const values = [...unique.values()];
    await db.transaction(async (tx) => {
      await tx.delete(poMasters);
      for (let i = 0; i < values.length; i += BATCH) {
        await tx.insert(poMasters).values(values.slice(i, i + BATCH));
      }
    });
    console.log(`Import master PO selesai: ${values.length} PO-Article dari ${rows.length} baris.`);
  } else {
    assertColumns(rows[0] ?? {}, ['AREA', 'DEFECT NAME', 'DESKRIPSI']);

    const unique = new Map<string, typeof defectMasters.$inferInsert>();
    for (const row of rows) {
      const area = row.AREA!.slice(0, 50);
      const name = row['DEFECT NAME']!.slice(0, 100);
      if (!area || !name) continue;
      unique.set(`${area}|${name}`, { area, name, description: row.DESKRIPSI! });
    }

    const values = [...unique.values()];
    await db.transaction(async (tx) => {
      await tx.delete(defectMasters);
      if (values.length > 0) await tx.insert(defectMasters).values(values);
    });
    console.log(`Import master defect selesai: ${values.length} defect.`);
  }
} finally {
  await pool.end();
}
