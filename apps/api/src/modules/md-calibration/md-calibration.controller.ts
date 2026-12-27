import {
  Body,
  BadRequestException,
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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@rqc/shared';
import {
  type MdCalibrationHistoryQuery,
  mdCalibrationHistoryQuerySchema,
  type MdCalibrationSessionInput,
  mdCalibrationSessionSchema,
  type MdCalibrationSlotDraftInput,
  mdCalibrationSlotDraftSchema,
  type MdCalibrationSlotInput,
  mdCalibrationSlotSchema,
} from '@rqc/validation';
import type { Response } from 'express';

import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { MdCalibrationService } from './md-calibration.service.js';

interface UploadedPhoto {
  buffer: Buffer;
}

@ApiTags('md-calibration')
@Roles('RQC')
@Controller('md-calibration')
export class MdCalibrationController {
  constructor(private readonly calibration: MdCalibrationService) {}

  @Get('machines/today')
  todayMachines(@CurrentUser() user: AuthUser) {
    return this.calibration.listTodayMachines(user.id);
  }

  @Get('history')
  history(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(mdCalibrationHistoryQuerySchema))
    query: MdCalibrationHistoryQuery,
  ) {
    return this.calibration.listHistory(user.id, query);
  }

  @Get('machines/:code')
  lookupMachine(@CurrentUser() user: AuthUser, @Param('code') code: string) {
    return this.calibration.lookupMachine(user.id, code);
  }

  @Post('sessions')
  startSession(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(mdCalibrationSessionSchema)) body: MdCalibrationSessionInput,
  ) {
    return this.calibration.createSession(user.id, body.machineId);
  }

  @Get('sessions/:id')
  session(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.calibration.getSession(user.id, id);
  }

  @Delete('sessions/:id')
  removeSession(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.calibration.removeSession(user.id, id);
  }

  @Post('slots/:id/start')
  startSlot(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.calibration.startSlot(user.id, id);
  }

  @Patch('slots/:id/draft')
  saveSlotDraft(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(mdCalibrationSlotDraftSchema)) body: MdCalibrationSlotDraftInput,
  ) {
    return this.calibration.saveSlotDraft(user.id, id, body);
  }

  @Patch('slots/:id')
  submitSlot(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(mdCalibrationSlotSchema)) body: MdCalibrationSlotInput,
  ) {
    return this.calibration.submitSlot(user.id, id, body);
  }

  @Post('slots/:id/photos')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  addPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() photo: UploadedPhoto | undefined,
  ) {
    if (!photo) throw new BadRequestException('Foto checklist wajib dilampirkan');
    return this.calibration.addSlotPhoto(user.id, id, photo.buffer);
  }

  @Get('photos/:id')
  async photo(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { stream, mimeType } = await this.calibration.openPhoto(user.id, id);
    response.set({
      'Cross-Origin-Resource-Policy': 'same-site',
      'Cache-Control': 'private, max-age=3600',
    });
    return new StreamableFile(stream, { type: mimeType });
  }
}
