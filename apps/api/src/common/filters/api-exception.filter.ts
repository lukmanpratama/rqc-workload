import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { type ApiFailure, ERROR_CODES, type ErrorCode } from '@rqc/shared';
import type { Response } from 'express';
import { ZodError } from 'zod';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ERROR_CODES.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ERROR_CODES.UNAUTHENTICATED,
  [HttpStatus.FORBIDDEN]: ERROR_CODES.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ERROR_CODES.NOT_FOUND,
  [HttpStatus.CONFLICT]: ERROR_CODES.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ERROR_CODES.PAYLOAD_TOO_LARGE,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ERROR_CODES.UNPROCESSABLE_ENTITY,
  [HttpStatus.TOO_MANY_REQUESTS]: ERROR_CODES.TOO_MANY_REQUESTS,
  [HttpStatus.SERVICE_UNAVAILABLE]: ERROR_CODES.SERVICE_UNAVAILABLE,
};

interface NormalizedError {
  status: number;
  message: string;
  code: ErrorCode;
  details: unknown[];
}

function normalize(exception: unknown): NormalizedError {
  if (exception instanceof ZodError) {
    return {
      status: HttpStatus.BAD_REQUEST,
      message: 'Validation failed',
      code: ERROR_CODES.VALIDATION_ERROR,
      details: exception.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    const fields: { message?: unknown; code?: ErrorCode; details?: unknown[] } =
      typeof body === 'string' ? { message: body } : body;
    const isMessageList = Array.isArray(fields.message);

    return {
      status,
      message: isMessageList
        ? 'Validation failed'
        : typeof fields.message === 'string'
          ? fields.message
          : exception.message,
      code: isMessageList
        ? ERROR_CODES.VALIDATION_ERROR
        : (fields.code ?? CODE_BY_STATUS[status] ?? ERROR_CODES.INTERNAL_ERROR),
      details: isMessageList ? (fields.message as unknown[]) : (fields.details ?? []),
    };
  }

  // Detail error internal tidak pernah dikirim ke client.
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Terjadi kesalahan pada server',
    code: ERROR_CODES.INTERNAL_ERROR,
    details: [],
  };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, message, code, details } = normalize(exception);

    if (code === ERROR_CODES.INTERNAL_ERROR) {
      this.logger.error(exception instanceof Error ? (exception.stack ?? exception) : exception);
    }

    const body: ApiFailure = { success: false, message, error: { code, details } };
    response.status(status).json(body);
  }
}
