import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AdminCellDetailDto, AdminCellRowDto, AdminItemDto } from '@rqc/shared';
import type { AdminCellInput, AdminChecklistQuery, AdminItemInput } from '@rqc/validation';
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
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { PaginatedResult } from '../../common/paginated-result.js';
import { DRIZZLE, type Database, type Transaction } from '../../database/database.provider.js';
import {
  cells,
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

const like = (q: string) => `%${q.replace(/[%_\\]/g, '')}%`;
const cellLabel = (number: number) => `Cell ${String(number).padStart(2, '0')}`;

type Filters = Pick<AdminChecklistQuery, 'from' | 'to' | 'factory' | 'status' | 'q'>;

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
          )
        : undefined,
    ];
    return and(...conditions);
  }

  private tally(result: 'OK' | 'NOT_OK' | 'NA') {
    return sql<number>`count(*) filter (where ${checklistItems.result} = ${result})::int`;
  }

  async list(query: AdminChecklistQuery): Promise<PaginatedResult<AdminCellRowDto>> {
    const where = this.where(query);
    const sortColumn = {
      date: dailyChecklists.checklistDate,
      factory: factories.name,
      cell: cells.number,
      nik: users.nik,
      rqc: users.name,
      po: dailyCellChecks.poNumber,
      ok: this.tally('OK'),
      notOk: this.tally('NOT_OK'),
      na: this.tally('NA'),
      pending: sql<number>`count(*) filter (where ${checklistItems.result} is null)::int`,
      status: dailyCellChecks.submittedAt,
    }[query.sortBy];
    const primaryOrder =
      query.sortOrder === 'asc' ? asc(sortColumn) : desc(sortColumn);

    const [total] = await this.db
      .select({ value: count() })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(where);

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
        findingCount: sql<number>`(select count(*)::int from ${validationFindings} where ${validationFindings.checklistItemId} = ${checklistItems.id})`,
      })
      .from(checklistItems)
      .where(eq(checklistItems.dailyCellCheckId, cellCheckId))
      .orderBy(asc(checklistItems.startTime), asc(checklistItems.number));

    const tally = (result: AdminItemDto['result']) =>
      items.filter((item) => item.result === result).length;

    const { submittedAt, cell, ...rest } = row;
    return {
      ...rest,
      cell: cellLabel(cell),
      sent: submittedAt !== null,
      ok: tally('OK'),
      notOk: tally('NOT_OK'),
      na: tally('NA'),
      pending: tally(null),
      items,
    };
  }

  /** Cell yang sudah dikirim juga boleh diubah admin; hasil yang diubah ikut tercatat. */
  async updateItem(itemId: string, input: AdminItemInput): Promise<AdminCellDetailDto> {
    const [item] = await this.db.select().from(checklistItems).where(eq(checklistItems.id, itemId));
    if (!item) throw new NotFoundException('Point tidak ditemukan');

    const result = input.result === undefined ? item.result : input.result;
    const remarks = input.remarks ?? item.remarks;

    await this.db
      .update(checklistItems)
      .set({
        result,
        // Remarks hanya berlaku untuk NOT OK pada point standar.
        remarks: remarksAllowed(item.type, result) ? remarks : '',
        detailResults: item.details.map(() => result),
      })
      .where(eq(checklistItems.id, itemId));

    return this.detail(item.dailyCellCheckId);
  }

  async updateCell(cellCheckId: string, input: AdminCellInput): Promise<AdminCellDetailDto> {
    const [cell] = await this.db
      .select({ checklistId: dailyCellChecks.dailyChecklistId })
      .from(dailyCellChecks)
      .where(eq(dailyCellChecks.id, cellCheckId));
    if (!cell) throw new NotFoundException('Cell tidak ditemukan');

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
      if (input.reopen) {
        await tx
          .update(dailyCellChecks)
          .set({ submittedAt: null })
          .where(eq(dailyCellChecks.id, cellCheckId));
        await this.refreshStatus(tx, cell.checklistId);
      }
    });

    return this.detail(cellCheckId);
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

  /** Satu baris per point, siap dibuka di Excel. */
  async exportCsv(filters: Filters): Promise<Buffer> {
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
    return toCsv(
      [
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
        'DEFECT',
      ],
      rows.map((r) => [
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
        r.defects,
      ]),
    );
  }
}
