// Mengganti password satu user dengan password sementara acak.
//   pnpm db:reset-password <NIK>
// Password sementara ditampilkan sekali di layar ini dan tidak disimpan di mana pun.
// Pemiliknya wajib menggantinya saat login, dan semua sesinya dicabut.
import { randomInt } from 'node:crypto';

import { eq } from 'drizzle-orm';

import { hashPassword } from '../modules/auth/password.js';
import { sessions, users } from './schema/index.js';
import { connect } from './seed/connect.js';

// Tanpa huruf dan angka yang mirip (0/O, 1/l/I) agar mudah dibacakan.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const LENGTH = 10;

const nik = process.argv.slice(2).find((arg) => !arg.startsWith('--'))?.trim();

if (!nik) {
  console.error('Pemakaian: pnpm db:reset-password <NIK>');
  process.exit(1);
}

const temporary = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const { pool, db } = connect();

try {
  const passwordHash = await hashPassword(temporary);
  const found = await db.transaction(async (tx) => {
    const [user] = await tx
      .update(users)
      .set({ passwordHash, mustChangePassword: true })
      .where(eq(users.nik, nik))
      .returning({ id: users.id, name: users.name, isActive: users.isActive });
    if (user) await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return user;
  });

  if (!found) {
    console.error(`NIK ${nik} tidak ditemukan.`);
    process.exitCode = 1;
  } else {
    console.log(`Password sementara untuk ${found.name} (NIK ${nik}): ${temporary}`);
    console.log('Berikan langsung kepada pemiliknya. Ia wajib menggantinya saat login.');
    if (!found.isActive) console.log('Catatan: akun ini nonaktif dan tetap tidak bisa login.');
  }
} finally {
  await pool.end();
}
