// Membuat atau memperbarui akun Admin. Password tidak disimpan di kode:
//   $env:ADMIN_PASSWORD='...'; pnpm db:create-admin [NIK] [Nama]
import { hashPassword } from '../modules/auth/password.js';
import { users } from './schema/index.js';
import { connect } from './seed/connect.js';

const [nik = 'admin', name = 'Administrator'] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD;

if (!password) {
  console.error('Isi dulu environment variable ADMIN_PASSWORD.');
  process.exit(1);
}

const { pool, db } = connect();

try {
  const passwordHash = await hashPassword(password);
  await db
    .insert(users)
    .values({ nik, name, role: 'ADMIN', passwordHash, isActive: true })
    .onConflictDoUpdate({
      target: users.nik,
      set: { name, role: 'ADMIN', passwordHash, isActive: true },
    });
  console.log(`Akun Admin siap: NIK ${nik}.`);
} finally {
  await pool.end();
}
