import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { AuthUser } from '@rqc/shared';
import type { LoginInput } from '@rqc/validation';
import { eq } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../database/database.provider.js';
import { users } from '../../database/schema/index.js';
import { LoginThrottle } from './login-throttle.js';
import { hashPassword, verifyPassword } from './password.js';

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
    return { id: user.id, nik: user.nik, name: user.name, role: user.role };
  }
}
