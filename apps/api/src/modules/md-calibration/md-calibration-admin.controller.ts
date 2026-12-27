import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import {
  type AdminListQuery,
  adminListQuerySchema,
  type MdMachineInput,
  mdMachineSchema,
} from '@rqc/validation';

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

  @Post()
  @ResponseMessage('Mesin Metal Detector ditambahkan')
  createMachine(@Body(new ZodValidationPipe(mdMachineSchema)) body: MdMachineInput) {
    return this.calibration.createMachine(body);
  }

  @Patch(':id')
  @ResponseMessage('Mesin Metal Detector diperbarui')
  updateMachine(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(mdMachineSchema)) body: MdMachineInput,
  ) {
    return this.calibration.updateMachine(id, body);
  }

  @Delete(':id')
  @ResponseMessage('Mesin Metal Detector dihapus')
  removeMachine(@Param('id', ParseUUIDPipe) id: string) {
    return this.calibration.removeMachine(id);
  }

  @Get('template')
  template(
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const isCsv = format === 'csv';
    const data = this.calibration.machineTemplate(isCsv ? 'csv' : 'xlsx');
    response.set({
      'Content-Type': isCsv
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="template-mesin-md.${isCsv ? 'csv' : 'xlsx'}"`,
    });
    return new StreamableFile(data);
  }

  @Post('import')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024, files: 1 } }))
  @ResponseMessage('Import mesin MD selesai')
  importMachines(@UploadedFile() file: UploadedExcel | undefined) {
    return this.calibration.importMachines(file?.buffer);
  }
}
