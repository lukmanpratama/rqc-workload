import { BadRequestException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { type AuthUser, ERROR_CODES } from '@rqc/shared';
import type { ChangePasswordInput, LoginInput } from '@rqc/validation';
import { eq } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../database/database.provider.js';
import { sessions, users } from '../../database/schema/index.js';
import { LoginThrottle } from './login-throttle.js';
import { hashPassword, verifyPassword } from './password.js';

function invalidField(path: keyof ChangePasswordInput, message: string): BadRequestException {
  return new BadRequestException({
    code: ERROR_CODES.VALIDATION_ERROR,
    message: 'Validation failed',
    details: [{ path, message }],
  });
}

@Injectable()
export class AuthService {
  /** Dipakai saat NIK tidak ada agar waktu respons tetap sama. */
  private readonly decoyHash = hashPassword('decoy-password');

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly throttle: LoginThrottle,
  ) {}

  async verifyCredentials({ nik, password }: LoginInput, ip: string): Promise<AuthUser> {
    this.throttle.assertAllowed(ip, nik);

    const [user] = await this.db.select().from(users).where(eq(users.nik, nik));
    const matches = await verifyPassword(password, user?.passwordHash ?? (await this.decoyHash));

    if (!user || !matches || !user.isActive) {
      this.throttle.recordFailure(ip, nik);
      throw new UnauthorizedException('NIK atau password salah');
    }

    this.throttle.recordSuccess(ip, nik);
    return {
      id: user.id,
      nik: user.nik,
      name: user.name,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    };
  }

  /**
   * Mengganti password dan mencabut semua sesi pengguna, termasuk sesi di perangkat lain.
   * Pemanggil wajib membuat sesi baru setelahnya.
   */
  async changePassword(user: AuthUser, input: ChangePasswordInput, ip: string): Promise<AuthUser> {
    // Batas yang sama dengan login: sesi yang dicuri tidak bisa dipakai menebak password.
    this.throttle.assertAllowed(ip, user.nik);

    const [row] = await this.db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, user.id));

    if (!row || !(await verifyPassword(input.currentPassword, row.passwordHash))) {
      this.throttle.recordFailure(ip, user.nik);
      throw invalidField('currentPassword', 'Password saat ini salah');
    }
    this.throttle.recordSuccess(ip, user.nik);

    if (input.newPassword === user.nik) {
      throw invalidField('newPassword', 'Password baru tidak boleh sama dengan NIK');
    }

    const passwordHash = await hashPassword(input.newPassword);

    await this.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash, mustChangePassword: false, passwordChangedAt: new Date() })
        .where(eq(users.id, user.id));
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
    });

    return { ...user, mustChangePassword: false };
  }
}
