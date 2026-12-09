import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ERROR_CODES } from '@rqc/shared';
import type { HealthStatus } from '@rqc/validation';
import { sql } from 'drizzle-orm';

import { DRIZZLE, type Database } from '../database/database.provider.js';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async check(): Promise<HealthStatus> {
    try {
      await this.db.execute(sql`select 1`);
    } catch (error) {
      this.logger.error(`Pemeriksaan database gagal: ${String(error)}`);
      throw new ServiceUnavailableException({
        code: ERROR_CODES.DATABASE_UNAVAILABLE,
        message: 'Database tidak dapat dihubungi',
      });
    }

    return { status: 'ok', database: 'up', timestamp: new Date().toISOString() };
  }
}
