import { Module } from '@nestjs/common';

import { FileStorageModule } from '../file-storage/file-storage.module.js';
import { MdCalibrationAdminController } from '../md-calibration/md-calibration-admin.controller.js';
import { MdCalibrationReportAdminController } from '../md-calibration/md-calibration-report-admin.controller.js';
import { MdCalibrationService } from '../md-calibration/md-calibration.service.js';
import { AdminChecklistsService } from './admin-checklists.service.js';
import { AdminController } from './admin.controller.js';
import { AdminMastersService } from './admin-masters.service.js';

@Module({
  imports: [FileStorageModule],
  controllers: [AdminController, MdCalibrationAdminController, MdCalibrationReportAdminController],
  providers: [AdminMastersService, AdminChecklistsService, MdCalibrationService],
})
export class AdminModule {}
