// Akun uji untuk development, agar pengujian tidak memakai akun karyawan.
// Hapus lagi dengan: pnpm db:seed:dev -- --remove
import { eq, inArray } from 'drizzle-orm';

import { hashPassword } from '../modules/auth/password.js';
import { dailyChecklists, users } from './schema/index.js';
import { connect } from './seed/connect.js';

// Hanya berlaku di database development.
const DEV_USER = { nik: '999001', name: 'RQC UJI COBA', role: 'RQC' as const };
const DEV_PASSWORD = 'uji-coba-lokal';

if (process.env.NODE_ENV === 'production') {
  console.error('Akun uji tidak boleh dibuat di production.');
  process.exit(1);
}

const { pool, db } = connect();

try {
  if (process.argv.includes('--remove')) {
    const ids = db.select({ id: users.id }).from(users).where(eq(users.nik, DEV_USER.nik));
    await db.delete(dailyChecklists).where(inArray(dailyChecklists.userId, ids));
    await db.delete(users).where(eq(users.nik, DEV_USER.nik));
    console.log('Akun uji dihapus.');
  } else {
    const passwordHash = await hashPassword(DEV_PASSWORD);
    // Akun uji tidak dipaksa ganti password agar bisa langsung dipakai.
    await db
      .insert(users)
      .values({ ...DEV_USER, passwordHash, mustChangePassword: false })
      .onConflictDoUpdate({
        target: users.nik,
        set: { passwordHash, mustChangePassword: false },
      });
    console.log(`Akun uji siap: NIK ${DEV_USER.nik} (password ada di src/database/seed-dev.ts).`);
  }
} finally {
  await pool.end();
}
