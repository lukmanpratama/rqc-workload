import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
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
import {
  type AdminCellInput,
  adminCellSchema,
  type AdminChecklistFacetQuery,
  adminChecklistFacetQuerySchema,
  type AdminChecklistQuery,
  adminChecklistQuerySchema,
  adminExportQuerySchema,
  type AdminItemInput,
  adminItemSchema,
  type AdminListQuery,
  adminListQuerySchema,
  type DefectMasterInput,
  defectMasterSchema,
  type ImportQuery,
  importQuerySchema,
  type PoMasterInput,
  poMasterSchema,
  type PointInput,
  pointSchema,
  type UserCreateInput,
  userCreateSchema,
  type UserUpdateInput,
  userUpdateSchema,
} from '@rqc/validation';
import type { AuthUser } from '@rqc/shared';
import type { Response } from 'express';

import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AdminChecklistsService } from './admin-checklists.service.js';
import { AdminMastersService } from './admin-masters.service.js';

const MAX_IMPORT_MB = 25;
const upload = FileInterceptor('file', {
  limits: { fileSize: MAX_IMPORT_MB * 1024 * 1024, files: 1 },
});

interface UploadedCsv {
  buffer: Buffer;
}

function csvFile(response: Response, name: string, data: Buffer): StreamableFile {
  response.set('Content-Disposition', `attachment; filename="${name}"`);
  return new StreamableFile(data, { type: 'text/csv; charset=utf-8' });
}

const stamp = () => new Date().toISOString().slice(0, 10);

@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly masters: AdminMastersService,
    private readonly checklists: AdminChecklistsService,
  ) {}

  // ---------- Master User ----------

  @Get('users')
  userList(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQuery) {
    return this.masters.userList(query);
  }

  @Post('users')
  @ResponseMessage('User ditambahkan')
  userCreate(@Body(new ZodValidationPipe(userCreateSchema)) body: UserCreateInput) {
    return this.masters.userCreate(body);
  }

  @Patch('users/:id')
  userUpdate(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(userUpdateSchema)) body: UserUpdateInput,
  ) {
    return this.masters.userUpdate(id, actor.id, body);
  }

  @Delete('users/:id')
  @ResponseMessage('User dihapus')
  userRemove(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.masters.userRemove(id, actor.id);
  }

  // ---------- Master PO ----------

  @Get('po-masters')
  poList(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQuery) {
    return this.masters.poList(query);
  }

  @Post('po-masters')
  @ResponseMessage('PO ditambahkan')
  poCreate(@Body(new ZodValidationPipe(poMasterSchema)) body: PoMasterInput) {
    return this.masters.poCreate(body);
  }

  @Patch('po-masters/:id')
  poUpdate(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(poMasterSchema)) body: PoMasterInput,
  ) {
    return this.masters.poUpdate(id, body);
  }

  @Delete('po-masters/:id')
  @ResponseMessage('PO dihapus')
  poRemove(@Param('id', ParseIntPipe) id: number) {
    return this.masters.poRemove(id);
  }

  @Post('po-masters/import')
  @HttpCode(200)
  @UseInterceptors(upload)
  @ResponseMessage('Import PO selesai')
  poImport(
    @UploadedFile() file: UploadedCsv | undefined,
    @Query(new ZodValidationPipe(importQuerySchema)) query: ImportQuery,
  ) {
    return this.masters.poImport(file?.buffer, query);
  }

  @Get('po-masters-export')
  async poExport(@Res({ passthrough: true }) response: Response) {
    return csvFile(response, `master-po-${stamp()}.csv`, await this.masters.poExport());
  }

  // ---------- Master Defect ----------

  @Get('defect-masters')
  defectList(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQuery) {
    return this.masters.defectList(query);
  }

  @Post('defect-masters')
  @ResponseMessage('Defect ditambahkan')
  defectCreate(@Body(new ZodValidationPipe(defectMasterSchema)) body: DefectMasterInput) {
    return this.masters.defectCreate(body);
  }

  @Patch('defect-masters/:id')
  defectUpdate(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(defectMasterSchema)) body: DefectMasterInput,
  ) {
    return this.masters.defectUpdate(id, body);
  }

  @Delete('defect-masters/:id')
  @ResponseMessage('Defect dihapus')
  defectRemove(@Param('id', ParseIntPipe) id: number) {
    return this.masters.defectRemove(id);
  }

  @Post('defect-masters/import')
  @HttpCode(200)
  @UseInterceptors(upload)
  @ResponseMessage('Import defect selesai')
  defectImport(
    @UploadedFile() file: UploadedCsv | undefined,
    @Query(new ZodValidationPipe(importQuerySchema)) query: ImportQuery,
  ) {
    return this.masters.defectImport(file?.buffer, query);
  }

  @Get('defect-masters-export')
  async defectExport(@Res({ passthrough: true }) response: Response) {
    return csvFile(response, `master-defect-${stamp()}.csv`, await this.masters.defectExport());
  }

  // ---------- Master Point SOP ----------

  @Get('points')
  pointList() {
    return this.masters.pointList();
  }

  @Post('points')
  @ResponseMessage('Point ditambahkan')
  pointCreate(@Body(new ZodValidationPipe(pointSchema)) body: PointInput) {
    return this.masters.pointCreate(body);
  }

  @Patch('points/:id')
  pointUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(pointSchema)) body: PointInput,
  ) {
    return this.masters.pointUpdate(id, body);
  }

  @Delete('points/:id')
  pointRemove(@Param('id', ParseUUIDPipe) id: string) {
    return this.masters.pointRemove(id);
  }

  @Get('points-export')
  async pointExport(@Res({ passthrough: true }) response: Response) {
    return csvFile(response, `master-point-sop-${stamp()}.csv`, await this.masters.pointExport());
  }

  // ---------- Data checklist ----------

  @Get('cells')
  cellList(@Query(new ZodValidationPipe(adminChecklistQuerySchema)) query: AdminChecklistQuery) {
    return this.checklists.list(query);
  }

  @Get('cells/facets')
  cellFilterOptions(
    @Query(new ZodValidationPipe(adminChecklistFacetQuerySchema))
    query: AdminChecklistFacetQuery,
  ) {
    return this.checklists.filterOptions(query);
  }

  @Get('cells-export')
  async cellExport(
    @Query(new ZodValidationPipe(adminExportQuerySchema))
    query: Pick<AdminChecklistQuery, 'from' | 'to' | 'factory' | 'status' | 'q'>,
    @Res({ passthrough: true }) response: Response,
  ) {
    return csvFile(
      response,
      `data-checklist-${stamp()}.csv`,
      await this.checklists.exportCsv(query),
    );
  }

  @Get('cells/:id')
  cellDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.checklists.detail(id);
  }

  @Patch('cells/:id')
  cellUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(adminCellSchema)) body: AdminCellInput,
  ) {
    return this.checklists.updateCell(id, body);
  }

  @Delete('cells/:id')
  @ResponseMessage('Cell dihapus')
  cellRemove(@Param('id', ParseUUIDPipe) id: string) {
    return this.checklists.removeCell(id);
  }

  @Patch('items/:id')
  itemUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(adminItemSchema)) body: AdminItemInput,
  ) {
    return this.checklists.updateItem(id, body);
  }

  @Delete('checklists/:id')
  @ResponseMessage('Checklist dihapus')
  checklistRemove(@Param('id', ParseUUIDPipe) id: string) {
    return this.checklists.removeChecklist(id);
  }
}
