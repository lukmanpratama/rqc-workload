import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiSuccess } from '@rqc/shared';
import { map, type Observable } from 'rxjs';

import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator.js';
import { PaginatedResult } from '../paginated-result.js';

@Injectable()
export class ApiResponseInterceptor implements NestInterceptor<unknown, unknown> {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler<unknown>): Observable<unknown> {
    const message =
      this.reflector.getAllAndOverride<string | undefined>(RESPONSE_MESSAGE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'OK';

    return next.handle().pipe(
      map((data): StreamableFile | ApiSuccess<unknown> => {
        // File dikirim apa adanya, tidak dibungkus JSON.
        if (data instanceof StreamableFile) return data;
        if (data instanceof PaginatedResult) {
          return { success: true, message, data: data.items, meta: data.meta };
        }
        return { success: true, message, data: data ?? null, meta: null };
      }),
    );
  }
}
