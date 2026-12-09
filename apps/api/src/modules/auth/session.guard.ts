import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES, type UserRole } from '@rqc/shared';

import {
  ALLOW_PENDING_PASSWORD_KEY,
  type AuthedRequest,
  IS_PUBLIC_KEY,
  ROLES_KEY,
} from './auth.decorators.js';
import { SessionService } from './session.service.js';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = this.sessions.readCookie(request);
    const user = token ? await this.sessions.findUser(token) : null;
    if (!user) throw new UnauthorizedException('Silakan masuk kembali');

    // Password bersama dari import tidak boleh dipakai untuk bekerja.
    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_PASSWORD_KEY, targets)
    ) {
      throw new ForbiddenException({
        code: ERROR_CODES.PASSWORD_CHANGE_REQUIRED,
        message: 'Ganti password terlebih dahulu',
      });
    }

    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, targets);
    if (roles && !roles.includes(user.role)) {
      throw new ForbiddenException('Akun ini tidak memiliki akses');
    }

    request.user = user;
    return true;
  }
}
