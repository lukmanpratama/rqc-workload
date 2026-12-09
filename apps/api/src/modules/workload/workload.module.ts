import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';

import type { Env } from '../../config/env.validation.js';
import { FileStorageModule } from '../file-storage/file-storage.module.js';
import { ChecklistReader } from './checklist.reader.js';
import { WorkloadController } from './workload.controller.js';
import { WorkloadService } from './workload.service.js';

@Module({
  imports: [
    FileStorageModule,
    // Tanpa opsi storage, multer menyimpan di memori sampai isinya diperiksa.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        limits: {
          fileSize: config.get('MAX_FILE_SIZE_MB', { infer: true }) * 1024 * 1024,
          files: 1,
        },
      }),
    }),
  ],
  controllers: [WorkloadController],
  providers: [WorkloadService, ChecklistReader],
})
export class WorkloadModule {}
