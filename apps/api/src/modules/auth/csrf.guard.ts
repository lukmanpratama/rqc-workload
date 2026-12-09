import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CSRF_HEADER_VALUE } from '@rqc/shared';
import type { Request } from 'express';

import type { Env } from '../../config/env.validation.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Request pengubah data wajib membawa header khusus (tidak bisa dikirim form
 * lintas situs tanpa preflight CORS) dan, bila ada, Origin yang terdaftar.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;

    const { origin } = request.headers;
    const allowed = this.config.get('WEB_ORIGIN', { infer: true });

    if (
      request.headers['x-requested-with'] !== CSRF_HEADER_VALUE ||
      (origin && !allowed.includes(origin))
    ) {
      throw new ForbiddenException('Permintaan ditolak');
    }

    return true;
  }
}
