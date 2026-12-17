import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';

import type { Env } from '../../config/env.validation.js';
import { FileStorageModule } from '../file-storage/file-storage.module.js';
import { MdCalibrationController } from './md-calibration.controller.js';
import { MdCalibrationService } from './md-calibration.service.js';

@Module({
  imports: [
    FileStorageModule,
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
  controllers: [MdCalibrationController],
  providers: [MdCalibrationService],
})
export class MdCalibrationModule {}
