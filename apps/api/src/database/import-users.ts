// Import user dari .xlsx.
// Mendukung format:
// 1. DATA USER REPORT.xlsx: NIK, Name, Building, Area, Job Title (opsional: PASSWORD)
// 2. Legacy: NIK, NAME, ROLE, PASSWORD
//   pnpm db:import-users "D:\RQC Checklist\DATA USER REPORT.xlsx" [--reset-password]
// User yang sudah ada diperbarui nama, role, building, dan areanya; passwordnya hanya
// diganti bila memakai --reset-password. User baru tanpa kolom PASSWORD diberi password awal = NIK.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { normalizeUserArea, USER_ROLES, type UserRole } from '@rqc/shared';

import { hashPassword } from '../modules/auth/password.js';
import { users } from './schema/index.js';
import { connect } from './seed/connect.js';
import { readFirstSheet } from './seed/xlsx-reader.js';

const args = process.argv.slice(2);
const resetPassword = args.includes('--reset-password');
const file = args.find((arg) => !arg.startsWith('--'));

if (!file) {
  console.error('Pemakaian: pnpm db:import-users "<file.xlsx>" [--reset-password]');
  process.exit(1);
}

const rows = readFirstSheet(await readFile(resolve(process.env.INIT_CWD ?? '.', file)));
const [header, ...body] = rows;

const optionalColumnOf = (...titles: string[]): string | undefined => {
  for (const title of titles) {
    const found = Object.entries(header ?? {}).find(
      ([, value]) => value.trim().toUpperCase() === title,
    );
    if (found) return found[0];
  }
  return undefined;
};

const requiredColumnOf = (...titles: string[]): string => {
  const col = optionalColumnOf(...titles);
  if (!col) throw new Error(`Kolom ${titles.join(' / ')} tidak ditemukan`);
  return col;
};

const columns = {
  nik: requiredColumnOf('NIK'),
  name: requiredColumnOf('NAME', 'NAMA'),
  role: requiredColumnOf('ROLE', 'JOB TITLE'),
  building: optionalColumnOf('BUILDING'),
  area: optionalColumnOf('AREA'),
  password: optionalColumnOf('PASSWORD'),
};

const isRole = (value: string): value is UserRole => (USER_ROLES as readonly string[]).includes(value);
const cleanText = (value: string | undefined) =>
  (value ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

// Seluruh baris diperiksa dulu agar import tidak berhenti di tengah.
const problems: string[] = [];
const seen = new Set<string>();
const records = body.flatMap((row, index) => {
  const nik = cleanText(row[columns.nik]);
  const name = cleanText(row[columns.name]);
  const role = cleanText(row[columns.role]).toUpperCase();
  const building = columns.building ? cleanText(row[columns.building]) : '';
  const area = columns.area ? normalizeUserArea(row[columns.area]) : '';
  const password = columns.password ? (row[columns.password] ?? '') : nik;
  if (!nik && !name) return [];

  const line = index + 2;
  if (!nik || nik.length > 20) problems.push(`baris ${line}: NIK kosong atau terlalu panjang`);
  if (seen.has(nik)) problems.push(`baris ${line}: NIK ganda`);
  if (!name) problems.push(`baris ${line}: NAME kosong`);
  if (!isRole(role)) problems.push(`baris ${line}: ROLE (${role}) tidak dikenal`);
  if (!password) problems.push(`baris ${line}: PASSWORD kosong`);
  seen.add(nik);

  return [{ nik, name, role: role as UserRole, building, area, password }];
});

if (problems.length > 0) {
  console.error(`Import dibatalkan:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

const { pool, db } = connect();

try {
  const prepared: (typeof users.$inferInsert)[] = [];
  for (const { password, ...user } of records) {
    prepared.push({ ...user, passwordHash: await hashPassword(password) });
  }

  await db.transaction(async (tx) => {
    for (const user of prepared) {
      const { name, role, building, area, passwordHash } = user;
      await tx
        .insert(users)
        .values(user)
        .onConflictDoUpdate({
          target: users.nik,
          set: resetPassword
            ? { name, role, building, area, passwordHash }
            : { name, role, building, area },
        });
    }
  });

  console.log(`Import selesai: ${prepared.length} user.`);
} finally {
  await pool.end();
}
