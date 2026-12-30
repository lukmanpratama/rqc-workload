import {
  BadRequestException,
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
  type AdminBulkFindingsInput,
  adminBulkFindingsSchema,
  type AdminCellInput,
  adminCellSchema,
  type AdminChecklistFacetQuery,
  adminChecklistFacetQuerySchema,
  type AdminChecklistQuery,
  adminChecklistQuerySchema,
  adminExportQuerySchema,
  type AdminFindingsFacetQuery,
  adminFindingsFacetQuerySchema,
  type AdminFindingsQuery,
  adminFindingsQuerySchema,
  type AdminItemInput,
  adminItemSchema,
  type AdminListQuery,
  adminListQuerySchema,
  type DefectMasterInput,
  defectMasterSchema,
  type ImportQuery,
  importQuerySchema,
  type PoFacetQuery,
  poFacetQuerySchema,
  type PoListQuery,
  poListQuerySchema,
  type PoMasterInput,
  poMasterSchema,
  type PointInput,
  pointSchema,
  type UpdateFindingInput,
  updateFindingSchema,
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
const photoUpload = FileInterceptor('photo', {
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
  poList(@Query(new ZodValidationPipe(poListQuerySchema)) query: PoListQuery) {
    return this.masters.poList(query);
  }

  @Get('po-masters/facets')
  poFacets(@Query(new ZodValidationPipe(poFacetQuerySchema)) query: PoFacetQuery) {
    return this.masters.poFacets(query);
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

  @Get('po-masters-template')
  poTemplate(
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const isCsv = format === 'csv';
    const data = this.masters.poTemplate(isCsv ? 'csv' : 'xlsx');
    if (isCsv) return csvFile(response, 'template-master-po.csv', data);
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="template-master-po.xlsx"',
    });
    return new StreamableFile(data);
  }

  // ---------- Master Defect ----------

  @Get('defect-options')
  defectOptions() {
    return this.masters.defectOptions();
  }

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

  @Get('defect-masters-template')
  defectTemplate(
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const isCsv = format === 'csv';
    const data = this.masters.defectTemplate(isCsv ? 'csv' : 'xlsx');
    if (isCsv) return csvFile(response, 'template-master-defect.csv', data);
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="template-master-defect.xlsx"',
    });
    return new StreamableFile(data);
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

  @Roles('ADMIN', 'SPV')
  @Get('cells')
  cellList(@Query(new ZodValidationPipe(adminChecklistQuerySchema)) query: AdminChecklistQuery) {
    return this.checklists.list(query);
  }

  @Roles('ADMIN', 'SPV')
  @Get('cells/facets')
  cellFilterOptions(
    @Query(new ZodValidationPipe(adminChecklistFacetQuerySchema))
    query: AdminChecklistFacetQuery,
  ) {
    return this.checklists.filterOptions(query);
  }

  @Roles('ADMIN', 'SPV')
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

  @Roles('ADMIN', 'SPV')
  @Get('cells-export-xlsx')
  async cellExportXlsx(
    @Query(new ZodValidationPipe(adminExportQuerySchema))
    query: Pick<AdminChecklistQuery, 'from' | 'to' | 'factory' | 'status' | 'q'>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.checklists.exportXlsx(query);
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="data-checklist-${stamp()}.xlsx"`,
    });
    return new StreamableFile(data);
  }

  @Roles('ADMIN', 'SPV')
  @Get('cells-export-pdf')
  async cellExportPdf(
    @Query(new ZodValidationPipe(adminExportQuerySchema))
    query: Pick<AdminChecklistQuery, 'from' | 'to' | 'factory' | 'status' | 'q'>,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.checklists.exportPdf(query);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="data-checklist-${stamp()}.pdf"`,
    });
    return new StreamableFile(data);
  }

  @Get('cells-template')
  cellTemplate(
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const isCsv = format === 'csv';
    const data = this.checklists.template(isCsv ? 'csv' : 'xlsx');
    if (isCsv) return csvFile(response, 'template-data-checklist.csv', data);
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="template-data-checklist.xlsx"',
    });
    return new StreamableFile(data);
  }

  @Post('cells/import')
  @HttpCode(200)
  @UseInterceptors(upload)
  @ResponseMessage('Import checklist selesai')
  cellImport(@UploadedFile() file: UploadedCsv | undefined) {
    return this.checklists.importChecklist(file?.buffer);
  }

  @Roles('ADMIN', 'SPV')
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

  @Get('factory-options')
  factoryOptions() {
    return this.checklists.factoryOptions();
  }

  @Get('model-options')
  modelOptions() {
    return this.checklists.modelOptions();
  }

  @Post('items/:id/photos')
  @UseInterceptors(photoUpload)
  itemPhotoAdd(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('kind') kind: string | undefined,
    @UploadedFile() file: UploadedCsv | undefined,
  ) {
    if (!file) throw new BadRequestException('Foto wajib dilampirkan');
    return this.checklists.addItemPhoto(
      id,
      file.buffer,
      kind === 'IMPROVEMENT' ? 'IMPROVEMENT' : 'FINDING',
    );
  }

  @Delete('item-photos/:id')
  itemPhotoRemove(@Param('id', ParseUUIDPipe) id: string) {
    return this.checklists.removeItemPhoto(id);
  }

  @Post('findings/:id/photos')
  @UseInterceptors(photoUpload)
  findingPhotoAdd(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('kind') kind: string | undefined,
    @UploadedFile() file: UploadedCsv | undefined,
  ) {
    if (!file) throw new BadRequestException('Foto wajib dilampirkan');
    return this.checklists.addFindingPhoto(
      id,
      file.buffer,
      kind === 'IMPROVEMENT' ? 'IMPROVEMENT' : 'FINDING',
    );
  }

  @Delete('photos/:id')
  findingPhotoRemove(@Param('id', ParseUUIDPipe) id: string) {
    return this.checklists.removeFindingPhoto(id);
  }

  @Patch('items/:id')
  itemUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(adminItemSchema)) body: AdminItemInput,
  ) {
    return this.checklists.updateItem(id, body);
  }

  @Patch('findings/bulk')
  @ResponseMessage('Defect massal diperbarui')
  findingBulkUpdate(
    @Body(new ZodValidationPipe(adminBulkFindingsSchema)) body: AdminBulkFindingsInput,
  ) {
    return this.checklists.bulkUpdateFindings(body);
  }

  @Roles('ADMIN', 'SPV')
  @Get('findings/facets')
  findingFacets(
    @Query(new ZodValidationPipe(adminFindingsFacetQuerySchema)) query: AdminFindingsFacetQuery,
  ) {
    return this.checklists.findingFacets(query);
  }

  @Roles('ADMIN', 'SPV')
  @Get('findings-export')
  async findingExport(
    @Query(new ZodValidationPipe(adminFindingsFacetQuerySchema)) query: AdminFindingsFacetQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    return csvFile(
      response,
      `data-defect-${stamp()}.csv`,
      await this.checklists.exportFindingsCsv(query),
    );
  }

  @Roles('ADMIN', 'SPV')
  @Get('findings-export-xlsx')
  async findingExportXlsx(
    @Query(new ZodValidationPipe(adminFindingsFacetQuerySchema)) query: AdminFindingsFacetQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.checklists.exportFindingsXlsx(query);
    response.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="data-defect-${stamp()}.xlsx"`,
    });
    return new StreamableFile(data);
  }

  @Roles('ADMIN', 'SPV')
  @Get('findings-export-pdf')
  async findingExportPdf(
    @Query(new ZodValidationPipe(adminFindingsFacetQuerySchema)) query: AdminFindingsFacetQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.checklists.exportFindingsPdf(query);
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="data-defect-${stamp()}.pdf"`,
    });
    return new StreamableFile(data);
  }

  @Roles('ADMIN', 'SPV')
  @Get('findings')
  findingList(@Query(new ZodValidationPipe(adminFindingsQuerySchema)) query: AdminFindingsQuery) {
    return this.checklists.findingList(query);
  }

  @Patch('findings/:id')
  findingUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateFindingSchema)) body: UpdateFindingInput,
  ) {
    return this.checklists.updateFinding(id, body);
  }

  @Delete('findings/:id')
  @ResponseMessage('Temuan defect dihapus')
  findingRemove(@Param('id', ParseUUIDPipe) id: string) {
    return this.checklists.removeFinding(id);
  }

  @Delete('checklists/:id')
  @ResponseMessage('Checklist dihapus')
  checklistRemove(@Param('id', ParseUUIDPipe) id: string) {
    return this.checklists.removeChecklist(id);
  }
}
