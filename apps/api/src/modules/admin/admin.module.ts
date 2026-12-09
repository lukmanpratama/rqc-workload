import { Module } from '@nestjs/common';

import { FileStorageModule } from '../file-storage/file-storage.module.js';
import { AdminChecklistsService } from './admin-checklists.service.js';
import { AdminController } from './admin.controller.js';
import { AdminMastersService } from './admin-masters.service.js';

@Module({
  imports: [FileStorageModule],
  controllers: [AdminController],
  providers: [AdminMastersService, AdminChecklistsService],
})
export class AdminModule {}
