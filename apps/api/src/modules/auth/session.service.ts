import { createHmac, randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '@rqc/shared';
import { and, eq, gt, lt } from 'drizzle-orm';
import type { CookieOptions, Request, Response } from 'express';

import type { Env } from '../../config/env.validation.js';
import { DRIZZLE, type Database } from '../../database/database.provider.js';
import { sessions, users } from '../../database/schema/index.js';

@Injectable()
export class SessionService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Database hanya menyimpan HMAC, sehingga isinya tidak bisa dipakai sebagai cookie. */
  private hash(token: string): string {
    const secret = this.config.get('SESSION_SECRET', { infer: true });
    return createHmac('sha256', secret).update(token).digest('hex');
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get('COOKIE_SECURE', { infer: true }),
      sameSite: this.config.get('COOKIE_SAME_SITE', { infer: true }),
      domain: this.config.get('COOKIE_DOMAIN', { infer: true }),
      path: '/',
    };
  }

  readCookie(request: Request): string | undefined {
    const name = `${this.config.get('SESSION_NAME', { infer: true })}=`;
    const pair = request.headers.cookie
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(name));

    return pair?.slice(name.length) || undefined;
  }

  async start(userId: string, response: Response): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    const maxAge = this.config.get('SESSION_MAX_AGE', { infer: true });

    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    await this.db
      .insert(sessions)
      .values({ id: this.hash(token), userId, expiresAt: new Date(Date.now() + maxAge) });

    response.cookie(this.config.get('SESSION_NAME', { infer: true }), token, {
      ...this.cookieOptions(),
      maxAge,
    });
  }

  async findUser(token: string): Promise<AuthUser | null> {
    const [user] = await this.db
      .select({
        id: users.id,
        nik: users.nik,
        name: users.name,
        role: users.role,
        building: users.building,
        area: users.area,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.id, this.hash(token)),
          gt(sessions.expiresAt, new Date()),
          eq(users.isActive, true),
        ),
      );

    return user ?? null;
  }

  async end(request: Request, response: Response): Promise<void> {
    const token = this.readCookie(request);
    if (token) await this.db.delete(sessions).where(eq(sessions.id, this.hash(token)));

    response.clearCookie(this.config.get('SESSION_NAME', { infer: true }), this.cookieOptions());
  }
}
