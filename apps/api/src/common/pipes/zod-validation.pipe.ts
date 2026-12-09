import type { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/** ZodError diubah menjadi 400 oleh ApiExceptionFilter. */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    return this.schema.parse(value);
  }
}
