import { Controller, Get, HttpCode, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { type AdminListQuery, adminListQuerySchema } from '@rqc/validation';

import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { Roles } from '../auth/auth.decorators.js';
import { MdCalibrationService } from './md-calibration.service.js';

interface UploadedExcel {
  buffer: Buffer;
}

@ApiTags('admin-md-calibration')
@Roles('ADMIN')
@Controller('admin/md-machines')
export class MdCalibrationAdminController {
  constructor(private readonly calibration: MdCalibrationService) {}

  @Get()
  listMachines(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQuery) {
    return this.calibration.listMachines(query);
  }

  @Post('import')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024, files: 1 } }))
  @ResponseMessage('Import mesin MD selesai')
  importMachines(@UploadedFile() file: UploadedExcel | undefined) {
    return this.calibration.importMachines(file?.buffer);
  }
}
