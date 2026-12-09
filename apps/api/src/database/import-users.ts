// Import user dari .xlsx berkolom NIK, NAME, ROLE, PASSWORD.
//   pnpm db:import-users "D:\DATA USER QDMS.xlsx" [--reset-password]
// User yang sudah ada diperbarui nama dan rolenya; passwordnya hanya diganti
// bila memakai --reset-password. Isi password tidak pernah ditampilkan.
// Password dari file selalu sementara: pemiliknya wajib menggantinya saat login.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { USER_ROLES, type UserRole } from '@rqc/shared';
import { inArray } from 'drizzle-orm';

import { hashPassword } from '../modules/auth/password.js';
import { sessions, users } from './schema/index.js';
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

const columnOf = (title: string): string => {
  const found = Object.entries(header ?? {}).find(
    ([, value]) => value.trim().toUpperCase() === title,
  );
  if (!found) throw new Error(`Kolom ${title} tidak ditemukan`);
  return found[0];
};

const columns = {
  nik: columnOf('NIK'),
  name: columnOf('NAME'),
  role: columnOf('ROLE'),
  password: columnOf('PASSWORD'),
};

const isRole = (value: string): value is UserRole => (USER_ROLES as readonly string[]).includes(value);

// Seluruh baris diperiksa dulu agar import tidak berhenti di tengah.
const problems: string[] = [];
const seen = new Set<string>();
const records = body.flatMap((row, index) => {
  const nik = row[columns.nik]?.trim() ?? '';
  const name = row[columns.name]?.trim() ?? '';
  const role = row[columns.role]?.trim().toUpperCase() ?? '';
  const password = row[columns.password] ?? '';
  if (!nik && !name) return [];

  const line = index + 2;
  if (!nik || nik.length > 20) problems.push(`baris ${line}: NIK kosong atau terlalu panjang`);
  if (seen.has(nik)) problems.push(`baris ${line}: NIK ganda`);
  if (!name) problems.push(`baris ${line}: NAME kosong`);
  if (!isRole(role)) problems.push(`baris ${line}: ROLE tidak dikenal`);
  if (!password) problems.push(`baris ${line}: PASSWORD kosong`);
  seen.add(nik);

  return [{ nik, name, role: role as UserRole, password }];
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
    const ids: string[] = [];
    for (const user of prepared) {
      const { name, role, passwordHash } = user;
      const [row] = await tx
        .insert(users)
        .values({ ...user, mustChangePassword: true })
        .onConflictDoUpdate({
          target: users.nik,
          set: resetPassword
            ? { name, role, passwordHash, mustChangePassword: true }
            : { name, role },
        })
        .returning({ id: users.id });
      if (row) ids.push(row.id);
    }

    // Password lama tidak berlaku lagi, jadi sesi yang sedang aktif ikut dicabut.
    if (resetPassword && ids.length > 0) {
      await tx.delete(sessions).where(inArray(sessions.userId, ids));
    }
  });

  console.log(`Import selesai: ${prepared.length} user.`);
} finally {
  await pool.end();
}
