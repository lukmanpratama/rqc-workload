import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  type MdCalibrationAdminCreateInput,
  mdCalibrationAdminCreateSchema,
  type MdCalibrationAdminFacetQuery,
  mdCalibrationAdminFacetQuerySchema,
  type MdCalibrationAdminQuery,
  mdCalibrationAdminQuerySchema,
  type MdCalibrationAdminUpdateInput,
  mdCalibrationAdminUpdateSchema,
} from '@rqc/validation';

import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { Roles } from '../auth/auth.decorators.js';
import { MdCalibrationService } from './md-calibration.service.js';

@ApiTags('admin-md-calibration')
@Roles('ADMIN')
@Controller('admin/md-calibrations')
export class MdCalibrationReportAdminController {
  constructor(private readonly calibration: MdCalibrationService) {}

  @Roles('ADMIN', 'SPV')
  @Get()
  list(
    @Query(new ZodValidationPipe(mdCalibrationAdminQuerySchema))
    query: MdCalibrationAdminQuery,
  ) {
    return this.calibration.listCalibrationReport(query);
  }

  @Roles('ADMIN', 'SPV')
  @Get('facets')
  facets(
    @Query(new ZodValidationPipe(mdCalibrationAdminFacetQuerySchema))
    query: MdCalibrationAdminFacetQuery,
  ) {
    return this.calibration.listCalibrationFacets(query);
  }

  @Roles('ADMIN', 'SPV')
  @Get('options')
  options() {
    return this.calibration.listCalibrationOptions();
  }

  @Roles('ADMIN', 'SPV')
  @Get('export')
  async exportCsv(
    @Query(new ZodValidationPipe(mdCalibrationAdminQuerySchema))
    query: MdCalibrationAdminQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    const stamp = new Date().toISOString().slice(0, 10);
    response.set('Content-Disposition', `attachment; filename="md-calibration-${stamp}.csv"`);
    return new StreamableFile(await this.calibration.exportCalibrationReportCsv(query), {
      type: 'text/csv; charset=utf-8',
    });
  }

  @Post()
  @ResponseMessage('Data kalibrasi MD ditambahkan')
  create(
    @Body(new ZodValidationPipe(mdCalibrationAdminCreateSchema))
    body: MdCalibrationAdminCreateInput,
  ) {
    return this.calibration.createAdminCalibration(body);
  }

  @Patch('slots/:id')
  @ResponseMessage('Jadwal kalibrasi MD diperbarui')
  updateSlot(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(mdCalibrationAdminUpdateSchema))
    body: MdCalibrationAdminUpdateInput,
  ) {
    return this.calibration.updateAdminCalibrationSlot(id, body);
  }

  @Delete(':id')
  @ResponseMessage('Data kalibrasi MD dihapus')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.calibration.removeAdminCalibration(id);
  }

  @Roles('ADMIN', 'SPV')
  @Get('photos/:id')
  async photo(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { stream, mimeType } = await this.calibration.openAdminPhoto(id);
    response.set({
      'Cross-Origin-Resource-Policy': 'same-site',
      'Cache-Control': 'private, max-age=3600',
    });
    return new StreamableFile(stream, { type: mimeType });
  }
}
