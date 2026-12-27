import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AuthUser } from '@rqc/shared';
import type { LoginInput, ResetPasswordInput } from '@rqc/validation';
import { eq } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../../database/database.provider.js';
import { sessions, users } from '../../database/schema/index.js';
import { LoginThrottle } from './login-throttle.js';
import { hashPassword, verifyPassword } from './password.js';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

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
      building: user.building,
      area: user.area,
    };
  }

  /**
   * Lupa password: identitas dibuktikan dengan NIK dan nama lengkap. Bukti ini lemah
   * (rekan kerja bisa mengetahuinya), jadi akun ADMIN tidak bisa direset lewat cara ini,
   * percobaan gagal dibatasi, dan semua sesi lama akun itu diakhiri.
   */
  async resetPassword({ nik, name, password }: ResetPasswordInput, ip: string): Promise<void> {
    const attempt = `reset:${nik}`;
    this.throttle.assertAllowed(ip, attempt);

    const [user] = await this.db.select().from(users).where(eq(users.nik, nik));
    if (!user || !user.isActive || user.role === 'ADMIN' || !sameName(user.name, name)) {
      this.throttle.recordFailure(ip, attempt);
      throw new UnprocessableEntityException('NIK dan nama tidak cocok. Hubungi Admin.');
    }

    const passwordHash = await hashPassword(password);
    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
    });

    this.throttle.recordSuccess(ip, attempt);
    this.logger.log(`Password direset sendiri: NIK ${user.nik} dari ${ip}`);
  }
}

/** Huruf besar/kecil dan spasi berlebih diabaikan. */
function sameName(stored: string, typed: string): boolean {
  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  return normalize(stored) === normalize(typed);
}
