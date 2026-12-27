import { Controller, Get, Param, ParseUUIDPipe, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  type DashboardChecklistsQuery,
  type DashboardChecklistItemsQuery,
  type DashboardQuery,
  dashboardChecklistItemsQuerySchema,
  dashboardChecklistsQuerySchema,
  dashboardQuerySchema,
  type DashboardRowsQuery,
  dashboardRowsQuerySchema,
} from '@rqc/validation';
import type { Response } from 'express';

import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { Public } from '../auth/auth.decorators.js';
import { DashboardService } from './dashboard.service.js';

/** Dashboard View terbuka tanpa login dan membaca data Cell yang sudah tersimpan. */
@ApiTags('dashboard')
@Public()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  overview(@Query(new ZodValidationPipe(dashboardQuerySchema)) query: DashboardQuery) {
    return this.dashboard.overview(query);
  }

  @Get('checklists')
  checklists(
    @Query(new ZodValidationPipe(dashboardChecklistsQuerySchema)) query: DashboardChecklistsQuery,
  ) {
    return this.dashboard.checklists(query);
  }

  @Get('checklist-items')
  checklistItems(
    @Query(new ZodValidationPipe(dashboardChecklistItemsQuerySchema))
    query: DashboardChecklistItemsQuery,
  ) {
    return this.dashboard.checklistItems(query);
  }

  @Get('rows')
  rows(@Query(new ZodValidationPipe(dashboardRowsQuerySchema)) query: DashboardRowsQuery) {
    return this.dashboard.rows(query);
  }

  @Get('items/:id')
  finding(@Param('id', ParseUUIDPipe) id: string) {
    return this.dashboard.finding(id);
  }

  @Get('photos/:id')
  async photo(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { stream, mimeType } = await this.dashboard.openPhoto(id);
    response.set({
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=3600',
    });
    return new StreamableFile(stream, { type: mimeType });
  }
}
