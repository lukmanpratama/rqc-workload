import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type AdminCellDetailDto,
  type AdminCellRowDto,
  type AdminFindingDto,
  type AdminFindingRowDto,
  type AdminItemDto,
  checklistMenuForArea,
  type ImportResultDto,
  MAX_PHOTOS_PER_FINDING,
  MAX_PHOTOS_PER_ITEM,
} from '@rqc/shared';
import type {
  AdminBulkFindingsInput,
  AdminCellInput,
  AdminChecklistFacetQuery,
  AdminChecklistQuery,
  AdminFindingsFacetQuery,
  AdminFindingsQuery,
  AdminItemInput,
  UpdateFindingInput,
} from '@rqc/validation';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';

import { PaginatedResult } from '../../common/paginated-result.js';
import { DRIZZLE, type Database, type Transaction } from '../../database/database.provider.js';
import {
  activities,
  activitySchedules,
  cells,
  checklistItemPhotos,
  checklistItems,
  dailyCellChecks,
  dailyChecklists,
  defectPhotos,
  factories,
  poMasters,
  users,
  validationFindings,
} from '../../database/schema/index.js';
import { FileStorageService } from '../file-storage/file-storage.service.js';
import { remarksAllowed } from '../workload/item-issues.js';
import { toCsv } from './csv.js';
import { toPdfTable } from './pdf.js';
import { parseTabular } from './tabular.js';
import { toXlsx } from './xlsx.js';

const like = (q: string) => `%${q.replace(/[%_\\]/g, '')}%`;
const cellLabel = (number: number) => `Cell ${String(number).padStart(2, '0')}`;
const matchesAny = (column: SQLWrapper, values: string[] | undefined): SQL | undefined =>
  values?.length ? or(...values.map((value) => sql`${column}::text = ${value}`)) : undefined;

type ColumnFilter = Pick<
  AdminChecklistQuery,
  | 'filterDate'
  | 'filterFactory'
  | 'filterCell'
  | 'filterNik'
  | 'filterRqc'
  | 'filterPo'
  | 'filterModel'
  | 'filterOk'
  | 'filterNotOk'
  | 'filterNa'
  | 'filterPending'
  | 'filterStatus'
>;
type Filters = Pick<AdminChecklistQuery, 'from' | 'to' | 'factory' | 'status' | 'q'> &
  Partial<ColumnFilter>;
const FACET_FILTER_KEYS: Record<AdminChecklistFacetQuery['field'], keyof ColumnFilter> = {
  date: 'filterDate',
  factory: 'filterFactory',
  cell: 'filterCell',
  nik: 'filterNik',
  rqc: 'filterRqc',
  po: 'filterPo',
  model: 'filterModel',
  ok: 'filterOk',
  notOk: 'filterNotOk',
  na: 'filterNa',
  pending: 'filterPending',
  status: 'filterStatus',
};

@Injectable()
export class AdminChecklistsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly storage: FileStorageService,
  ) {}

  private where(filters: Filters): SQL | undefined {
    const conditions: (SQL | undefined)[] = [
      filters.from ? gte(dailyChecklists.checklistDate, filters.from) : undefined,
      filters.to ? lte(dailyChecklists.checklistDate, filters.to) : undefined,
      filters.factory ? eq(factories.name, filters.factory) : undefined,
      filters.status === 'sent' ? isNotNull(dailyCellChecks.submittedAt) : undefined,
      filters.status === 'draft' ? isNull(dailyCellChecks.submittedAt) : undefined,
      filters.q
        ? or(
            ilike(users.nik, like(filters.q)),
            ilike(users.name, like(filters.q)),
            ilike(dailyCellChecks.poNumber, like(filters.q)),
            ilike(dailyCellChecks.model, like(filters.q)),
          )
        : undefined,
      matchesAny(
        sql<string>`${dailyChecklists.checklistDate}::text`,
        filters.filterDate,
      ),
      matchesAny(factories.name, filters.filterFactory),
      matchesAny(sql<string>`'Cell ' || lpad(${cells.number}::text, 2, '0')`, filters.filterCell),
      matchesAny(users.nik, filters.filterNik),
      matchesAny(users.name, filters.filterRqc),
      matchesAny(
        sql<string>`case when ${dailyCellChecks.poNumber} = '' then '–' else ${dailyCellChecks.poNumber} end`,
        filters.filterPo,
      ),
      matchesAny(
        sql<string>`case when ${dailyCellChecks.model} = '' then '–' else ${dailyCellChecks.model} end`,
        filters.filterModel,
      ),
      matchesAny(
        sql<string>`case when ${dailyCellChecks.submittedAt} is null then 'Draft' else 'Terkirim' end`,
        filters.filterStatus,
      ),
    ];
    return and(...conditions);
  }

  private tally(result: 'OK' | 'NOT_OK' | 'NA') {
    return sql<number>`count(*) filter (where ${checklistItems.result} = ${result})::int`;
  }

  private aggregateFilter(query: AdminChecklistQuery): SQL | undefined {
    const filterCounts = (expression: SQL, values: string[]) =>
      values.length
        ? or(...values.map((value) => sql`${expression}::text = ${value}`))
        : undefined;
    return and(
      filterCounts(this.tally('OK'), query.filterOk),
      filterCounts(this.tally('NOT_OK'), query.filterNotOk),
      filterCounts(this.tally('NA'), query.filterNa),
      filterCounts(
        sql<number>`count(*) filter (where ${checklistItems.result} is null)::int`,
        query.filterPending,
      ),
    );
  }

  async list(query: AdminChecklistQuery): Promise<PaginatedResult<AdminCellRowDto>> {
    const where = this.where(query);
    const aggregateFilter = this.aggregateFilter(query);
    const sortColumn = {
      date: dailyChecklists.checklistDate,
      factory: factories.name,
      cell: cells.number,
      nik: users.nik,
      rqc: users.name,
      po: dailyCellChecks.poNumber,
      model: dailyCellChecks.model,
      ok: this.tally('OK'),
      notOk: this.tally('NOT_OK'),
      na: this.tally('NA'),
      pending: sql<number>`count(*) filter (where ${checklistItems.result} is null)::int`,
      status: dailyCellChecks.submittedAt,
    }[query.sortBy];
    const primaryOrder =
      query.sortOrder === 'asc' ? asc(sortColumn) : desc(sortColumn);

    const matchingCells = this.db
      .select({ id: dailyCellChecks.id })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .leftJoin(checklistItems, eq(checklistItems.dailyCellCheckId, dailyCellChecks.id))
      .where(where)
      .groupBy(dailyCellChecks.id)
      .having(aggregateFilter)
      .as('matching_cells');
    const [total] = await this.db.select({ value: count() }).from(matchingCells);

    const rows = await this.db
      .select({
        id: dailyCellChecks.id,
        checklistId: dailyChecklists.id,
        date: dailyChecklists.checklistDate,
        factory: factories.name,
        cell: cells.number,
        nik: users.nik,
        rqc: users.name,
        poNumber: dailyCellChecks.poNumber,
        model: dailyCellChecks.model,
        submittedAt: dailyCellChecks.submittedAt,
        ok: this.tally('OK'),
        notOk: this.tally('NOT_OK'),
        na: this.tally('NA'),
        pending: sql<number>`count(*) filter (where ${checklistItems.result} is null)::int`,
      })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .leftJoin(checklistItems, eq(checklistItems.dailyCellCheckId, dailyCellChecks.id))
      .where(where)
      .groupBy(
        dailyCellChecks.id,
        dailyChecklists.id,
        factories.name,
        cells.number,
        users.nik,
        users.name,
      )
      .having(aggregateFilter)
      .orderBy(primaryOrder, desc(dailyChecklists.checklistDate), asc(factories.name), asc(cells.number))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return new PaginatedResult(
      rows.map(({ submittedAt, cell, ...row }) => ({
        ...row,
        cell: cellLabel(cell),
        sent: submittedAt !== null,
      })),
      query.page,
      query.limit,
      total?.value ?? 0,
    );
  }

  async filterOptions(
    query: AdminChecklistFacetQuery,
  ): Promise<{ value: string; count: number }[]> {
    const filterKey = FACET_FILTER_KEYS[query.field];
    const facetQuery = { ...query };
    facetQuery[filterKey] = [];
    const status = sql<string>`case when ${dailyCellChecks.submittedAt} is null then 'Draft' else 'Terkirim' end`;
    const po = sql<string>`case when ${dailyCellChecks.poNumber} = '' then '–' else ${dailyCellChecks.poNumber} end`;
    const model = sql<string>`case when ${dailyCellChecks.model} = '' then '–' else ${dailyCellChecks.model} end`;
    const valueColumns: Record<AdminChecklistFacetQuery['field'], SQLWrapper> = {
      date: dailyChecklists.checklistDate,
      factory: factories.name,
      cell: sql<string>`'Cell ' || lpad(${cells.number}::text, 2, '0')`,
      nik: users.nik,
      rqc: users.name,
      po,
      model,
      ok: this.tally('OK'),
      notOk: this.tally('NOT_OK'),
      na: this.tally('NA'),
      pending: sql<number>`count(*) filter (where ${checklistItems.result} is null)::int`,
      status,
    };
    const aggregateFacet = ['ok', 'notOk', 'na', 'pending'].includes(query.field);
    const valueColumn = aggregateFacet
      ? sql<string>`${valueColumns[query.field]}::text`
      : sql<string>`${valueColumns[query.field]}`;
    const needsAggregateRows =
      aggregateFacet ||
      Boolean(
        facetQuery.filterOk.length ||
          facetQuery.filterNotOk.length ||
          facetQuery.filterNa.length ||
          facetQuery.filterPending.length,
      );
    const baseQuery = this.db
      .select({ value: valueColumn, count: count() })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId));

    if (!needsAggregateRows) {
      return baseQuery
        .where(this.where(facetQuery))
        .groupBy(valueColumn)
        .orderBy(asc(valueColumn))
        .limit(1_000);
    }

    const groupColumns = aggregateFacet
      ? [dailyCellChecks.id]
      : [dailyCellChecks.id, valueColumn];
    const matchingCells = this.db
      .select({ value: valueColumn })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .leftJoin(checklistItems, eq(checklistItems.dailyCellCheckId, dailyCellChecks.id))
      .where(this.where(facetQuery))
      .groupBy(...groupColumns)
      .having(this.aggregateFilter(facetQuery))
      .as('matching_checklist_cells');

    return this.db
      .select({ value: matchingCells.value, count: count() })
      .from(matchingCells)
      .groupBy(matchingCells.value)
      .orderBy(asc(matchingCells.value))
      .limit(1_000);
  }

  async detail(cellCheckId: string): Promise<AdminCellDetailDto> {
    const [row] = await this.db
      .select({
        id: dailyCellChecks.id,
        checklistId: dailyChecklists.id,
        date: dailyChecklists.checklistDate,
        factory: factories.name,
        cell: cells.number,
        nik: users.nik,
        rqc: users.name,
        poNumber: dailyCellChecks.poNumber,
        article: dailyCellChecks.article,
        model: dailyCellChecks.model,
        destination: dailyCellChecks.destination,
        submittedAt: dailyCellChecks.submittedAt,
      })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(eq(dailyCellChecks.id, cellCheckId));
    if (!row) throw new NotFoundException('Cell tidak ditemukan');

    const items = await this.db
      .select({
        id: checklistItems.id,
        startTime: checklistItems.startTime,
        endTime: checklistItems.endTime,
        number: checklistItems.number,
        area: checklistItems.area,
        process: checklistItems.process,
        title: checklistItems.title,
        type: checklistItems.type,
        result: checklistItems.result,
        remarks: checklistItems.remarks,
        supervisor: checklistItems.supervisor,
        improvementNotes: checklistItems.improvementNotes,
        findingCount: sql<number>`(select count(*)::int from ${validationFindings} where ${validationFindings.checklistItemId} = ${checklistItems.id})`,
      })
      .from(checklistItems)
      .where(eq(checklistItems.dailyCellCheckId, cellCheckId))
      .orderBy(asc(checklistItems.startTime), asc(checklistItems.number));

    const itemIds = items.map((item) => item.id);
    const findingRows =
      itemIds.length > 0
        ? await this.db
            .select({
              id: validationFindings.id,
              itemId: validationFindings.checklistItemId,
              defectName: validationFindings.defectName,
              qty: validationFindings.qty,
              improvementNotes: validationFindings.improvementNotes,
            })
            .from(validationFindings)
            .where(inArray(validationFindings.checklistItemId, itemIds))
            .orderBy(asc(validationFindings.createdAt), asc(validationFindings.id))
        : [];

    const findingIds = findingRows.map((finding) => finding.id);
    const defectPhotoRows =
      findingIds.length > 0
        ? await this.db
            .select({
              id: defectPhotos.id,
              findingId: defectPhotos.validationFindingId,
              kind: defectPhotos.kind,
            })
            .from(defectPhotos)
            .where(inArray(defectPhotos.validationFindingId, findingIds))
            .orderBy(asc(defectPhotos.createdAt), asc(defectPhotos.id))
        : [];

    const itemPhotoRows =
      itemIds.length > 0
        ? await this.db
            .select({
              id: checklistItemPhotos.id,
              itemId: checklistItemPhotos.checklistItemId,
              kind: checklistItemPhotos.kind,
            })
            .from(checklistItemPhotos)
            .where(inArray(checklistItemPhotos.checklistItemId, itemIds))
            .orderBy(asc(checklistItemPhotos.createdAt), asc(checklistItemPhotos.id))
        : [];

    const photosByFinding = new Map<string, string[]>();
    const improvementByFinding = new Map<string, string[]>();
    for (const photo of defectPhotoRows) {
      const target = photo.kind === 'IMPROVEMENT' ? improvementByFinding : photosByFinding;
      const list = target.get(photo.findingId) ?? [];
      list.push(photo.id);
      target.set(photo.findingId, list);
    }

    const findingsByItem = new Map<string, AdminFindingDto[]>();
    for (const finding of findingRows) {
      const list = findingsByItem.get(finding.itemId) ?? [];
      list.push({
        id: finding.id,
        defectName: finding.defectName,
        qty: finding.qty,
        improvementNotes: finding.improvementNotes,
        photos: photosByFinding.get(finding.id) ?? [],
        improvementPhotos: improvementByFinding.get(finding.id) ?? [],
      });
      findingsByItem.set(finding.itemId, list);
    }

    const photosByItem = new Map<string, string[]>();
    const improvementByItem = new Map<string, string[]>();
    for (const photo of itemPhotoRows) {
      const target = photo.kind === 'IMPROVEMENT' ? improvementByItem : photosByItem;
      const list = target.get(photo.itemId) ?? [];
      list.push(photo.id);
      target.set(photo.itemId, list);
    }

    const itemsWithDetails: AdminItemDto[] = items.map((item) => ({
      ...item,
      photos: photosByItem.get(item.id) ?? [],
      improvementPhotos: improvementByItem.get(item.id) ?? [],
      findings: findingsByItem.get(item.id) ?? [],
    }));

    const tally = (result: AdminItemDto['result']) =>
      itemsWithDetails.filter((item) => item.result === result).length;

    const { submittedAt, cell, ...rest } = row;
    return {
      ...rest,
      cell: cellLabel(cell),
      cellNumber: cell,
      sent: submittedAt !== null,
      ok: tally('OK'),
      notOk: tally('NOT_OK'),
      na: tally('NA'),
      pending: tally(null),
      items: itemsWithDetails,
    };
  }

  /** Cell yang sudah dikirim juga boleh diubah admin; hasil yang diubah ikut tercatat. */
  async updateItem(itemId: string, input: AdminItemInput): Promise<AdminCellDetailDto> {
    const [item] = await this.db.select().from(checklistItems).where(eq(checklistItems.id, itemId));
    if (!item) throw new NotFoundException('Point tidak ditemukan');

    const result = input.result === undefined ? item.result : input.result;
    const remarks = input.remarks ?? item.remarks;
    const supervisor = input.supervisor ?? item.supervisor;
    const improvementNotes = input.improvementNotes ?? item.improvementNotes;
    const allowNotes = remarksAllowed(item.type, result);

    await this.db
      .update(checklistItems)
      .set({
        result,
        // Remarks dan pengawas hanya berlaku untuk NOT OK pada point standar.
        remarks: allowNotes ? remarks : '',
        supervisor: allowNotes ? supervisor : '',
        improvementNotes: result === 'NOT_OK' ? improvementNotes : '',
        detailResults: item.details.map(() => result),
      })
      .where(eq(checklistItems.id, itemId));

    return this.detail(item.dailyCellCheckId);
  }

  async updateFinding(findingId: string, input: UpdateFindingInput): Promise<AdminCellDetailDto> {
    const [row] = await this.db
      .select({
        id: validationFindings.id,
        defectName: validationFindings.defectName,
        qty: validationFindings.qty,
        improvementNotes: validationFindings.improvementNotes,
        cellCheckId: checklistItems.dailyCellCheckId,
      })
      .from(validationFindings)
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .where(eq(validationFindings.id, findingId));
    if (!row) throw new NotFoundException('Defect tidak ditemukan');

    await this.db
      .update(validationFindings)
      .set({
        defectName: input.defectName === undefined ? row.defectName : input.defectName,
        qty: input.qty === undefined ? row.qty : input.qty,
        improvementNotes:
          input.improvementNotes === undefined ? row.improvementNotes : input.improvementNotes,
      })
      .where(eq(validationFindings.id, findingId));

    return this.detail(row.cellCheckId);
  }

  async removeFinding(findingId: string): Promise<{ id: string }> {
    const [row] = await this.db
      .select({ id: validationFindings.id })
      .from(validationFindings)
      .where(eq(validationFindings.id, findingId));
    if (!row) throw new NotFoundException('Defect tidak ditemukan');

    const photos = await this.db
      .select({ key: defectPhotos.storageKey })
      .from(defectPhotos)
      .where(eq(defectPhotos.validationFindingId, findingId));
    await this.db.delete(validationFindings).where(eq(validationFindings.id, findingId));
    await this.storage.remove(photos.map((p) => p.key));
    return { id: findingId };
  }

  async updateCell(cellCheckId: string, input: AdminCellInput): Promise<AdminCellDetailDto> {
    const [current] = await this.db
      .select({
        checklistId: dailyCellChecks.dailyChecklistId,
        cellId: dailyCellChecks.cellId,
        factoryId: cells.factoryId,
        factoryName: factories.name,
        cellNumber: cells.number,
      })
      .from(dailyCellChecks)
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(eq(dailyCellChecks.id, cellCheckId));
    if (!current) throw new NotFoundException('Cell tidak ditemukan');

    await this.db.transaction(async (tx) => {
      if (input.poMasterId !== undefined) {
        const [po] =
          input.poMasterId === null
            ? []
            : await tx.select().from(poMasters).where(eq(poMasters.id, input.poMasterId));
        if (input.poMasterId !== null && !po) throw new NotFoundException('PO tidak ditemukan');
        await tx
          .update(dailyCellChecks)
          .set({
            poNumber: po?.poNumber ?? '',
            article: po?.article ?? '',
            model: po?.model ?? '',
            destination: po?.destination ?? '',
          })
          .where(eq(dailyCellChecks.id, cellCheckId));
      }
      if (input.factoryName !== undefined || input.cellNumber !== undefined) {
        const targetFactoryName = input.factoryName ?? current.factoryName;
        const targetCellNumber = input.cellNumber ?? current.cellNumber;
        const [factory] = await tx
          .select({ id: factories.id })
          .from(factories)
          .where(eq(factories.name, targetFactoryName));
        if (!factory) throw new NotFoundException(`Factory "${targetFactoryName}" tidak ditemukan`);
        await tx
          .insert(cells)
          .values({ factoryId: factory.id, number: targetCellNumber })
          .onConflictDoNothing();
        const [targetCell] = await tx
          .select({ id: cells.id })
          .from(cells)
          .where(and(eq(cells.factoryId, factory.id), eq(cells.number, targetCellNumber)));
        if (!targetCell) throw new NotFoundException('Cell tidak ditemukan');
        if (targetCell.id !== current.cellId) {
          const [dup] = await tx
            .select({ id: dailyCellChecks.id })
            .from(dailyCellChecks)
            .where(
              and(
                eq(dailyCellChecks.dailyChecklistId, current.checklistId),
                eq(dailyCellChecks.cellId, targetCell.id),
                ne(dailyCellChecks.id, cellCheckId),
              ),
            );
          if (dup) {
            throw new ConflictException(
              `${targetFactoryName} · ${cellLabel(targetCellNumber)} sudah ada di checklist ini`,
            );
          }
          await tx
            .update(dailyCellChecks)
            .set({ cellId: targetCell.id })
            .where(eq(dailyCellChecks.id, cellCheckId));
        }
      }
      if (input.model !== undefined) {
        await tx
          .update(dailyCellChecks)
          .set({ model: input.model })
          .where(eq(dailyCellChecks.id, cellCheckId));
      }
      if (input.reopen) {
        await tx
          .update(dailyCellChecks)
          .set({ submittedAt: null })
          .where(eq(dailyCellChecks.id, cellCheckId));
        await this.refreshStatus(tx, current.checklistId);
      }
    });

    return this.detail(cellCheckId);
  }

  async factoryOptions(): Promise<string[]> {
    const rows = await this.db.select({ name: factories.name }).from(factories).orderBy(asc(factories.name));
    return rows.map((r) => r.name);
  }

  async modelOptions(): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ model: poMasters.model })
      .from(poMasters)
      .orderBy(asc(poMasters.model));
    return rows.map((r) => r.model).filter(Boolean);
  }

  async addItemPhoto(
    itemId: string,
    data: Buffer,
    kind: 'FINDING' | 'IMPROVEMENT' = 'FINDING',
  ): Promise<AdminCellDetailDto> {
    const [item] = await this.db
      .select({ id: checklistItems.id, cellCheckId: checklistItems.dailyCellCheckId })
      .from(checklistItems)
      .where(eq(checklistItems.id, itemId));
    if (!item) throw new NotFoundException('Point tidak ditemukan');

    const existing = await this.db
      .select({ id: checklistItemPhotos.id })
      .from(checklistItemPhotos)
      .where(and(eq(checklistItemPhotos.checklistItemId, itemId), eq(checklistItemPhotos.kind, kind)));
    if (existing.length >= MAX_PHOTOS_PER_ITEM) {
      throw new UnprocessableEntityException(`Maksimal ${MAX_PHOTOS_PER_ITEM} foto`);
    }

    const image = await this.storage.saveImage(data);
    try {
      await this.db.insert(checklistItemPhotos).values({
        checklistItemId: itemId,
        storageKey: image.key,
        mimeType: image.mimeType,
        sizeBytes: image.size,
        kind,
      });
    } catch (error) {
      await this.storage.remove([image.key]);
      throw error;
    }
    return this.detail(item.cellCheckId);
  }

  async removeItemPhoto(photoId: string): Promise<AdminCellDetailDto> {
    const [photo] = await this.db
      .select({
        id: checklistItemPhotos.id,
        key: checklistItemPhotos.storageKey,
        cellCheckId: checklistItems.dailyCellCheckId,
      })
      .from(checklistItemPhotos)
      .innerJoin(checklistItems, eq(checklistItems.id, checklistItemPhotos.checklistItemId))
      .where(eq(checklistItemPhotos.id, photoId));
    if (!photo) throw new NotFoundException('Foto tidak ditemukan');

    await this.db.delete(checklistItemPhotos).where(eq(checklistItemPhotos.id, photoId));
    await this.storage.remove([photo.key]);
    return this.detail(photo.cellCheckId);
  }

  async addFindingPhoto(
    findingId: string,
    data: Buffer,
    kind: 'FINDING' | 'IMPROVEMENT' = 'FINDING',
  ): Promise<AdminCellDetailDto> {
    const [finding] = await this.db
      .select({
        id: validationFindings.id,
        cellCheckId: checklistItems.dailyCellCheckId,
      })
      .from(validationFindings)
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .where(eq(validationFindings.id, findingId));
    if (!finding) throw new NotFoundException('Defect tidak ditemukan');

    const existing = await this.db
      .select({ id: defectPhotos.id })
      .from(defectPhotos)
      .where(and(eq(defectPhotos.validationFindingId, findingId), eq(defectPhotos.kind, kind)));
    if (existing.length >= MAX_PHOTOS_PER_FINDING) {
      throw new UnprocessableEntityException(`Maksimal ${MAX_PHOTOS_PER_FINDING} foto`);
    }

    const image = await this.storage.saveImage(data);
    try {
      await this.db.insert(defectPhotos).values({
        validationFindingId: findingId,
        storageKey: image.key,
        mimeType: image.mimeType,
        sizeBytes: image.size,
        kind,
      });
    } catch (error) {
      await this.storage.remove([image.key]);
      throw error;
    }
    return this.detail(finding.cellCheckId);
  }

  async removeFindingPhoto(photoId: string): Promise<AdminCellDetailDto> {
    const [photo] = await this.db
      .select({
        id: defectPhotos.id,
        key: defectPhotos.storageKey,
        cellCheckId: checklistItems.dailyCellCheckId,
      })
      .from(defectPhotos)
      .innerJoin(validationFindings, eq(validationFindings.id, defectPhotos.validationFindingId))
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .where(eq(defectPhotos.id, photoId));
    if (!photo) throw new NotFoundException('Foto tidak ditemukan');

    await this.db.delete(defectPhotos).where(eq(defectPhotos.id, photoId));
    await this.storage.remove([photo.key]);
    return this.detail(photo.cellCheckId);
  }

  private async refreshStatus(tx: Transaction, checklistId: string): Promise<void> {
    const [open] = await tx
      .select({ value: count() })
      .from(dailyCellChecks)
      .where(
        and(eq(dailyCellChecks.dailyChecklistId, checklistId), isNull(dailyCellChecks.submittedAt)),
      );
    await tx
      .update(dailyChecklists)
      .set(
        open?.value
          ? { status: 'DRAFT', submittedAt: null }
          : { status: 'SUBMITTED', submittedAt: new Date() },
      )
      .where(eq(dailyChecklists.id, checklistId));
  }

  private async photoKeys(cellCheckIds: string[]): Promise<string[]> {
    if (cellCheckIds.length === 0) return [];
    const rows = await this.db
      .select({ key: defectPhotos.storageKey })
      .from(defectPhotos)
      .innerJoin(validationFindings, eq(validationFindings.id, defectPhotos.validationFindingId))
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .where(inArray(checklistItems.dailyCellCheckId, cellCheckIds));
    return rows.map((row) => row.key);
  }

  async removeCell(cellCheckId: string): Promise<void> {
    const [cell] = await this.db
      .select({ checklistId: dailyCellChecks.dailyChecklistId })
      .from(dailyCellChecks)
      .where(eq(dailyCellChecks.id, cellCheckId));
    if (!cell) throw new NotFoundException('Cell tidak ditemukan');

    const keys = await this.photoKeys([cellCheckId]);
    await this.db.transaction(async (tx) => {
      await tx.delete(dailyCellChecks).where(eq(dailyCellChecks.id, cellCheckId));
      const [left] = await tx
        .select({ value: count() })
        .from(dailyCellChecks)
        .where(eq(dailyCellChecks.dailyChecklistId, cell.checklistId));
      if (left?.value) await this.refreshStatus(tx, cell.checklistId);
      else await tx.delete(dailyChecklists).where(eq(dailyChecklists.id, cell.checklistId));
    });
    await this.storage.remove(keys);
  }

  async removeChecklist(checklistId: string): Promise<void> {
    const cellRows = await this.db
      .select({ id: dailyCellChecks.id })
      .from(dailyCellChecks)
      .where(eq(dailyCellChecks.dailyChecklistId, checklistId));
    const removed = await this.db
      .select({ id: dailyChecklists.id })
      .from(dailyChecklists)
      .where(eq(dailyChecklists.id, checklistId));
    if (removed.length === 0) throw new NotFoundException('Checklist tidak ditemukan');

    const keys = await this.photoKeys(cellRows.map((row) => row.id));
    await this.db.delete(dailyChecklists).where(eq(dailyChecklists.id, checklistId));
    await this.storage.remove(keys);
  }

  private async exportData(filters: Filters) {
    const rows = await this.db
      .select({
        date: dailyChecklists.checklistDate,
        factory: factories.name,
        cell: cells.number,
        nik: users.nik,
        rqc: users.name,
        po: dailyCellChecks.poNumber,
        article: dailyCellChecks.article,
        model: dailyCellChecks.model,
        destination: dailyCellChecks.destination,
        sent: dailyCellChecks.submittedAt,
        startTime: checklistItems.startTime,
        endTime: checklistItems.endTime,
        number: checklistItems.number,
        area: checklistItems.area,
        process: checklistItems.process,
        title: checklistItems.title,
        result: checklistItems.result,
        remarks: checklistItems.remarks,
        supervisor: checklistItems.supervisor,
        defects: sql<string>`coalesce((select string_agg(${validationFindings.defectName} || ' (' || coalesce(${validationFindings.qty}::text, '-') || ')', ', ') from ${validationFindings} where ${validationFindings.checklistItemId} = ${checklistItems.id}), '')`,
      })
      .from(checklistItems)
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(this.where(filters))
      .orderBy(
        asc(dailyChecklists.checklistDate),
        asc(factories.name),
        asc(cells.number),
        asc(checklistItems.startTime),
        asc(checklistItems.number),
      );

    const resultLabel = { OK: 'OK', NOT_OK: 'NOT OK', NA: 'NA' } as const;
    const headers = [
      'TANGGAL',
      'JAM',
      'FACTORY',
      'CELL',
      'NIK',
      'RQC',
      'PO',
      'ARTICLE',
      'MODEL',
      'DESTINATION',
      'TERKIRIM',
      'AREA',
      'PROSES',
      'NO',
      'POINT SOP',
      'HASIL',
      'REMARKS',
      'PENGAWAS',
      'DEFECT',
    ];
    const data = rows.map((r) => [
      r.date,
      `${r.startTime}-${r.endTime}`,
      r.factory,
      cellLabel(r.cell),
      r.nik,
      r.rqc,
      r.po,
      r.article,
      r.model,
      r.destination,
      r.sent ? 'Ya' : 'Belum',
      r.area,
      r.process,
      r.number,
      r.title,
      r.result ? resultLabel[r.result] : '',
      r.remarks,
      r.supervisor,
      r.defects,
    ]);
    return { headers, data };
  }

  /** Satu baris per point, siap dibuka di Excel. */
  async exportCsv(filters: Filters): Promise<Buffer> {
    const { headers, data } = await this.exportData(filters);
    return toCsv(headers, data);
  }

  async exportXlsx(filters: Filters): Promise<Buffer> {
    const { headers, data } = await this.exportData(filters);
    return toXlsx(headers, data, 'Data Checklist');
  }

  async exportPdf(filters: Filters): Promise<Buffer> {
    const { data } = await this.exportData(filters);
    const pdfHeaders = [
      'TANGGAL',
      'JAM',
      'FACTORY',
      'CELL',
      'RQC',
      'MODEL',
      'AREA',
      'NO',
      'POINT SOP',
      'HASIL',
      'REMARKS',
      'PENGAWAS',
      'DEFECT',
    ];
    const pdfRows = data.map((r) => [
      r[0],
      r[1],
      r[2],
      r[3],
      r[5],
      r[8],
      r[11],
      r[13],
      r[14],
      r[15],
      r[16],
      r[17],
      r[18],
    ]);
    return toPdfTable(
      'Laporan Data Checklist RQC',
      pdfHeaders,
      pdfRows,
      [10, 11, 9, 7, 14, 14, 14, 3, 28, 6, 14, 12, 18],
    );
  }

  template(format: 'csv' | 'xlsx'): Buffer {
    const headers = [
      'TANGGAL',
      'NIK',
      'FACTORY',
      'CELL',
      'MODEL',
      'JAM',
      'AREA',
      'NO',
      'HASIL',
      'REMARKS',
      'PENGAWAS',
    ];
    const sample = [
      [
        '2026-12-24',
        '151309',
        'Factory 1',
        '1',
        'ADIZERO BK',
        '08:00-09:00',
        'Area Assembling',
        '1',
        'OK',
        '',
        '',
      ],
    ];
    return format === 'xlsx' ? toXlsx(headers, sample, 'Template Checklist') : toCsv(headers, sample);
  }

  async importChecklist(file: Buffer | undefined): Promise<ImportResultDto> {
    const rows = parseTabular(file, ['TANGGAL', 'NIK', 'FACTORY', 'CELL', 'HASIL']);
    let added = 0;
    let updated = 0;
    let skipped = 0;

    const parseResult = (raw: string): 'OK' | 'NOT_OK' | 'NA' | null => {
      const upper = raw.trim().toUpperCase().replace(/\s+/g, '_');
      if (upper === 'OK') return 'OK';
      if (upper === 'NOT_OK' || upper === 'NOTOK') return 'NOT_OK';
      if (upper === 'NA') return 'NA';
      return null;
    };

    await this.db.transaction(async (tx) => {
      const userRows = await tx
        .select({ id: users.id, nik: users.nik, area: users.area, building: users.building })
        .from(users);
      const userByNik = new Map(userRows.map((u) => [u.nik, u] as const));
      const factoryRows = await tx.select().from(factories);
      const factoryByName = new Map(factoryRows.map((f) => [f.name.toLowerCase(), f] as const));

      for (const row of rows) {
        const date = (row.TANGGAL ?? '').trim();
        const nik = (row.NIK ?? '').trim();
        const factoryName = (row.FACTORY ?? '').trim().toLowerCase();
        const cellMatch = /\d+/.exec(row.CELL ?? '');
        const cellNumber = cellMatch ? Number.parseInt(cellMatch[0], 10) : 0;
        const result = parseResult(row.HASIL ?? '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !nik || !cellNumber || !result) {
          skipped += 1;
          continue;
        }
        const user = userByNik.get(nik);
        const factory = factoryByName.get(factoryName);
        if (!user || !factory) {
          skipped += 1;
          continue;
        }

        const checklistType = checklistMenuForArea(user.area, user.building)?.type ?? 'CUT_TO_BOX';
        await tx
          .insert(dailyChecklists)
          .values({ userId: user.id, checklistDate: date, checklistType })
          .onConflictDoNothing();
        const [checklist] = await tx
          .select({ id: dailyChecklists.id, checklistType: dailyChecklists.checklistType })
          .from(dailyChecklists)
          .where(
            and(
              eq(dailyChecklists.userId, user.id),
              eq(dailyChecklists.checklistDate, date),
              eq(dailyChecklists.checklistType, checklistType),
            ),
          );
        if (!checklist) {
          skipped += 1;
          continue;
        }

        await tx
          .insert(cells)
          .values({ factoryId: factory.id, number: cellNumber })
          .onConflictDoNothing();
        const [cell] = await tx
          .select({ id: cells.id })
          .from(cells)
          .where(and(eq(cells.factoryId, factory.id), eq(cells.number, cellNumber)));
        if (!cell) {
          skipped += 1;
          continue;
        }

        const [createdCell] = await tx
          .insert(dailyCellChecks)
          .values({
            dailyChecklistId: checklist.id,
            cellId: cell.id,
            model: (row.MODEL ?? '').trim(),
          })
          .onConflictDoNothing()
          .returning({ id: dailyCellChecks.id });
        const [cellCheck] = createdCell
          ? [createdCell]
          : await tx
              .select({ id: dailyCellChecks.id })
              .from(dailyCellChecks)
              .where(
                and(
                  eq(dailyCellChecks.dailyChecklistId, checklist.id),
                  eq(dailyCellChecks.cellId, cell.id),
                ),
              );
        if (!cellCheck) {
          skipped += 1;
          continue;
        }

        if (createdCell) {
          added += 1;
          const schedules = await tx
            .select({ schedule: activitySchedules, activity: activities })
            .from(activitySchedules)
            .innerJoin(activities, eq(activities.id, activitySchedules.activityId))
            .where(
              and(
                eq(activitySchedules.isActive, true),
                eq(activities.checklistType, checklist.checklistType),
              ),
            );
          if (schedules.length > 0) {
            await tx.insert(checklistItems).values(
              schedules.map(({ schedule, activity }) => ({
                dailyCellCheckId: cellCheck.id,
                activityScheduleId: schedule.id,
                startTime: schedule.startTime,
                endTime: schedule.endTime,
                number: schedule.number,
                area: activity.area,
                process: activity.process,
                title: activity.title,
                details: activity.details,
                detailResults: activity.details.map(() => null),
                type: activity.type,
              })),
            );
          }
        }

        const modelVal = (row.MODEL ?? '').trim();
        if (modelVal) {
          await tx
            .update(dailyCellChecks)
            .set({ model: modelVal })
            .where(eq(dailyCellChecks.id, cellCheck.id));
        }

        const areaVal = (row.AREA ?? '').trim();
        const noVal = Number.parseInt((row.NO ?? '').trim(), 10);
        const jamVal = (row.JAM ?? '').trim();
        const startTime = jamVal.includes('-') ? jamVal.split('-')[0]!.trim() : '';

        const itemFilters: SQL[] = [eq(checklistItems.dailyCellCheckId, cellCheck.id)];
        if (areaVal) itemFilters.push(ilike(checklistItems.area, areaVal));
        if (Number.isInteger(noVal) && noVal > 0) itemFilters.push(eq(checklistItems.number, noVal));
        if (startTime) itemFilters.push(eq(checklistItems.startTime, startTime));

        const matchedItems = await tx
          .select({ id: checklistItems.id, type: checklistItems.type })
          .from(checklistItems)
          .where(and(...itemFilters));
        if (matchedItems.length === 0) {
          skipped += 1;
          continue;
        }
        const remarksVal = (row.REMARKS ?? '').trim();
        const supervisorVal = (row.PENGAWAS ?? '').trim();
        for (const item of matchedItems) {
          const allowNotes = remarksAllowed(item.type, result);
          await tx
            .update(checklistItems)
            .set({
              result,
              remarks: allowNotes ? remarksVal : '',
              supervisor: allowNotes ? supervisorVal : '',
            })
            .where(eq(checklistItems.id, item.id));
          updated += 1;
        }
      }
    });

    return { added, updated, skipped };
  }

  private findingWhere(query: AdminFindingsFacetQuery) {
    const conditions: (SQL | undefined)[] = [
      query.from ? gte(dailyChecklists.checklistDate, query.from) : undefined,
      query.to ? lte(dailyChecklists.checklistDate, query.to) : undefined,
      query.factory ? ilike(factories.name, like(query.factory)) : undefined,
      query.defect ? ilike(validationFindings.defectName, like(query.defect)) : undefined,
      query.filterDate.length > 0
        ? inArray(dailyChecklists.checklistDate, query.filterDate)
        : undefined,
      query.filterFactory.length > 0 ? inArray(factories.name, query.filterFactory) : undefined,
      query.filterRqc.length > 0 ? inArray(users.name, query.filterRqc) : undefined,
      query.filterArea.length > 0 ? inArray(checklistItems.area, query.filterArea) : undefined,
      query.filterDefect.length > 0
        ? inArray(validationFindings.defectName, query.filterDefect)
        : undefined,
      query.filterQty.length > 0
        ? inArray(sql<string>`COALESCE(${validationFindings.qty}::text, '')`, query.filterQty)
        : undefined,
      query.q
        ? or(
            ilike(validationFindings.defectName, like(query.q)),
            ilike(checklistItems.title, like(query.q)),
            ilike(checklistItems.area, like(query.q)),
            ilike(users.name, like(query.q)),
            ilike(users.nik, like(query.q)),
          )
        : undefined,
    ];
    return and(...conditions);
  }

  private findingOrder(sortBy: AdminFindingsQuery['sortBy'], sortOrder: 'asc' | 'desc') {
    const dir = sortOrder === 'desc' ? desc : asc;
    if (sortBy === 'date') return [dir(dailyChecklists.checklistDate)];
    if (sortBy === 'factory') return [dir(factories.name), dir(cells.number)];
    if (sortBy === 'rqc') return [dir(users.name)];
    if (sortBy === 'area') return [dir(checklistItems.area), dir(checklistItems.title)];
    if (sortBy === 'defectName') return [dir(validationFindings.defectName)];
    if (sortBy === 'qty') return [dir(validationFindings.qty)];
    return [desc(dailyChecklists.checklistDate), asc(factories.name), asc(cells.number)];
  }

  async findingList(query: AdminFindingsQuery): Promise<PaginatedResult<AdminFindingRowDto>> {
    const where = this.findingWhere(query);

    const [total] = await this.db
      .select({ value: count() })
      .from(validationFindings)
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(where);

    const rows = await this.db
      .select({
        id: validationFindings.id,
        date: dailyChecklists.checklistDate,
        factory: factories.name,
        cell: cells.number,
        nik: users.nik,
        rqc: users.name,
        area: checklistItems.area,
        process: checklistItems.process,
        title: checklistItems.title,
        defectName: validationFindings.defectName,
        qty: validationFindings.qty,
        improvementNotes: validationFindings.improvementNotes,
      })
      .from(validationFindings)
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(where)
      .orderBy(...this.findingOrder(query.sortBy, query.sortOrder))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    const findingIds = rows.map((r) => r.id);
    const photoRows =
      findingIds.length === 0
        ? []
        : await this.db
            .select({
              id: defectPhotos.id,
              findingId: defectPhotos.validationFindingId,
              kind: defectPhotos.kind,
            })
            .from(defectPhotos)
            .where(inArray(defectPhotos.validationFindingId, findingIds))
            .orderBy(asc(defectPhotos.createdAt), asc(defectPhotos.id));

    const photosByFinding = new Map<string, string[]>();
    const improvementByFinding = new Map<string, string[]>();
    for (const p of photoRows) {
      const target = p.kind === 'IMPROVEMENT' ? improvementByFinding : photosByFinding;
      const list = target.get(p.findingId) ?? [];
      list.push(p.id);
      target.set(p.findingId, list);
    }

    return new PaginatedResult(
      rows.map((r) => ({
        ...r,
        cell: cellLabel(r.cell),
        photos: photosByFinding.get(r.id) ?? [],
        improvementPhotos: improvementByFinding.get(r.id) ?? [],
      })),
      query.page,
      query.limit,
      total?.value ?? 0,
    );
  }

  async findingFacets(query: AdminFindingsFacetQuery) {
    const where = this.findingWhere({
      ...query,
      filterDate: [],
      filterFactory: [],
      filterRqc: [],
      filterArea: [],
      filterDefect: [],
      filterQty: [],
    });
    const rows = await this.db
      .select({
        date: dailyChecklists.checklistDate,
        factory: factories.name,
        rqc: users.name,
        area: checklistItems.area,
        defectName: validationFindings.defectName,
        qty: validationFindings.qty,
      })
      .from(validationFindings)
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(where);

    const countOptions = (values: string[], cmp?: (a: string, b: string) => number) => {
      const counts = new Map<string, number>();
      for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
      return [...counts.entries()]
        .sort(([a], [b]) => (cmp ? cmp(a, b) : a.localeCompare(b)))
        .map(([value, total]) => ({ value, count: total }));
    };
    return {
      dates: countOptions(rows.map((r) => r.date), (a, b) => b.localeCompare(a)),
      factories: countOptions(rows.map((r) => r.factory)),
      rqcs: countOptions(rows.map((r) => r.rqc)),
      areas: countOptions(rows.map((r) => r.area)),
      defects: countOptions(rows.map((r) => r.defectName)),
      qtys: countOptions(
        rows.map((r) => (r.qty === null ? '' : String(r.qty))),
        (a, b) => a.localeCompare(b, undefined, { numeric: true }),
      ),
    };
  }

  private async exportFindingsData(query: AdminFindingsFacetQuery) {
    const where = this.findingWhere(query);
    const rows = await this.db
      .select({
        date: dailyChecklists.checklistDate,
        factory: factories.name,
        cell: cells.number,
        nik: users.nik,
        rqc: users.name,
        area: checklistItems.area,
        process: checklistItems.process,
        title: checklistItems.title,
        defectName: validationFindings.defectName,
        qty: validationFindings.qty,
        improvementNotes: validationFindings.improvementNotes,
      })
      .from(validationFindings)
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(where)
      .orderBy(desc(dailyChecklists.checklistDate), asc(factories.name), asc(cells.number));

    const headers = [
      'TANGGAL',
      'FACTORY',
      'CELL',
      'NIK',
      'RQC',
      'AREA',
      'PROCESS',
      'POINT SOP',
      'DEFECT NAME',
      'QTY',
      'KETERANGAN IMPROVEMENT',
    ];
    const data = rows.map((r) => [
      r.date,
      r.factory,
      cellLabel(r.cell),
      r.nik,
      r.rqc,
      r.area,
      r.process,
      r.title,
      r.defectName,
      r.qty === null ? '' : String(r.qty),
      r.improvementNotes,
    ]);
    return { headers, data };
  }

  async exportFindingsCsv(query: AdminFindingsFacetQuery): Promise<Buffer> {
    const { headers, data } = await this.exportFindingsData(query);
    return toCsv(headers, data);
  }

  async exportFindingsXlsx(query: AdminFindingsFacetQuery): Promise<Buffer> {
    const { headers, data } = await this.exportFindingsData(query);
    return toXlsx(headers, data, 'Data Defect');
  }

  async exportFindingsPdf(query: AdminFindingsFacetQuery): Promise<Buffer> {
    const { headers, data } = await this.exportFindingsData(query);
    return toPdfTable(
      'Laporan Temuan Defect RQC',
      headers,
      data,
      [10, 11, 7, 8, 14, 13, 11, 28, 18, 5, 19],
    );
  }

  async bulkUpdateFindings(input: AdminBulkFindingsInput): Promise<{ updated: number }> {
    const patch: { defectName?: string; qty?: number | null; improvementNotes?: string } = {};
    if (input.defectName !== undefined) patch.defectName = input.defectName;
    if (input.qty !== undefined) patch.qty = input.qty;
    if (input.improvementNotes !== undefined) patch.improvementNotes = input.improvementNotes;

    const rows = await this.db
      .update(validationFindings)
      .set(patch)
      .where(inArray(validationFindings.id, input.ids))
      .returning({ id: validationFindings.id });
    return { updated: rows.length };
  }
}
