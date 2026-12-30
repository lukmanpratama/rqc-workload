import {
  BadRequestException,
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
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@rqc/shared';
import {
  type AddCellsInput,
  addCellsSchema,
  type HistoryQuery,
  historyQuerySchema,
  type PoSearchQuery,
  poSearchQuerySchema,
  type TodayQuery,
  todayQuerySchema,
  type UpdateCellInput,
  updateCellSchema,
  type UpdateFindingInput,
  updateFindingSchema,
  type UpdateItemInput,
  updateItemSchema,
} from '@rqc/validation';
import type { Response } from 'express';

import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { WorkloadService } from './workload.service.js';

interface UploadedPhoto {
  buffer: Buffer;
}

// Semua method memakai id pengguna dari sesi; RQC lain tidak bisa dijangkau.
@ApiTags('workload')
@Roles('RQC')
@Controller('workload')
export class WorkloadController {
  constructor(private readonly workload: WorkloadService) {}

  @Get('today')
  today(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(todayQuerySchema)) query: TodayQuery,
  ) {
    return this.workload.today(user.id, query.type);
  }

  @Get('history')
  history(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(historyQuerySchema)) query: HistoryQuery,
  ) {
    return this.workload.history(user.id, query);
  }

  @Post('daily')
  @ResponseMessage('Cell ditambahkan ke checklist hari ini')
  addCells(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(addCellsSchema)) body: AddCellsInput,
  ) {
    return this.workload.addCells(user.id, body);
  }

  @Get('daily/:id')
  getOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workload.getOne(user.id, id);
  }

  @Get('defects')
  defects() {
    return this.workload.defects();
  }

  @Get('cells/:id/po-options')
  poOptions(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(poSearchQuerySchema)) query: PoSearchQuery,
  ) {
    return this.workload.poOptions(user.id, id, query.q);
  }

  @Get('cells/:id/model-options')
  modelOptions(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(poSearchQuerySchema)) query: PoSearchQuery,
  ) {
    return this.workload.modelOptions(user.id, id, query.q);
  }

  @Post('cells/:id/submit')
  @HttpCode(200)
  @ResponseMessage('Cell terkirim')
  submitCell(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workload.submitCell(user.id, id);
  }

  @Patch('cells/:id')
  updateCell(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCellSchema)) body: UpdateCellInput,
  ) {
    return this.workload.updateCell(user.id, id, body);
  }

  @Delete('cells/:id')
  removeCell(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workload.removeCell(user.id, id);
  }

  @Patch('items/:id')
  updateItem(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateItemSchema)) body: UpdateItemInput,
  ) {
    return this.workload.updateItem(user.id, id, body);
  }

  @Post('items/:id/photos')
  @UseInterceptors(FileInterceptor('photo'))
  addItemPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('kind') kind: string | undefined,
    @UploadedFile() photo: UploadedPhoto | undefined,
  ) {
    if (!photo) throw new BadRequestException('Foto wajib dilampirkan');
    return this.workload.addItemPhoto(
      user.id,
      id,
      photo.buffer,
      kind === 'IMPROVEMENT' ? 'IMPROVEMENT' : 'FINDING',
    );
  }

  @Post('items/:id/findings')
  addFinding(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workload.addFinding(user.id, id);
  }

  @Patch('findings/:id')
  updateFinding(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateFindingSchema)) body: UpdateFindingInput,
  ) {
    return this.workload.updateFinding(user.id, id, body);
  }

  @Delete('findings/:id')
  removeFinding(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workload.removeFinding(user.id, id);
  }

  @Post('findings/:id/photos')
  @UseInterceptors(FileInterceptor('photo'))
  addPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('kind') kind: string | undefined,
    @UploadedFile() photo: UploadedPhoto | undefined,
  ) {
    if (!photo) throw new BadRequestException('Foto wajib dilampirkan');
    return this.workload.addPhoto(
      user.id,
      id,
      photo.buffer,
      kind === 'IMPROVEMENT' ? 'IMPROVEMENT' : 'FINDING',
    );
  }

  @Get('photos/:id')
  async photo(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { stream, mimeType } = await this.workload.openPhoto(user.id, id);
    response.set({
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'private, max-age=3600',
    });
    return new StreamableFile(stream, { type: mimeType });
  }

  @Delete('photos/:id')
  removePhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workload.removePhoto(user.id, id);
  }

  @Delete('item-photos/:id')
  removeItemPhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.workload.removeItemPhoto(user.id, id);
  }
}
