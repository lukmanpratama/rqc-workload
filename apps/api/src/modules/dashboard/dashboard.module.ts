import { Module } from '@nestjs/common';

import { FileStorageModule } from '../file-storage/file-storage.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

@Module({
  imports: [FileStorageModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
