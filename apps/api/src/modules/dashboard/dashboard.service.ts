import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DashboardAreaDto,
  DashboardChecklistRowDto,
  DashboardCounts,
  DashboardDefectDto,
  DashboardFindingDto,
  DashboardOverviewDto,
  DashboardPointDto,
  DashboardProcessDto,
  DashboardRankDto,
  DashboardTopDto,
} from '@rqc/shared';
import type { DashboardQuery, DashboardRowsQuery } from '@rqc/validation';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  sql,
  type SQL,
} from 'drizzle-orm';

import type { Env } from '../../config/env.validation.js';
import { DRIZZLE, type Database } from '../../database/database.provider.js';
import {
  cells,
  checklistItems,
  dailyCellChecks,
  dailyChecklists,
  defectPhotos,
  factories,
  users,
  validationFindings,
} from '../../database/schema/index.js';
import { FileStorageService } from '../file-storage/file-storage.service.js';

const DEFAULT_RANGE_DAYS = 30;
const NO_PROCESS = 'Lainnya';

const pct = (part: number, total: number) =>
  total === 0 ? 0 : Math.round((part / total) * 1000) / 10;

export function toCounts(ok: number, notOk: number): DashboardCounts {
  const total = ok + notOk;
  return { ok, notOk, total, okPct: pct(ok, total), notOkPct: pct(notOk, total) };
}

/**
 * Dashboard hanya menghitung point dari Cell yang sudah dikirim dan yang dinilai
 * OK atau NOT OK. NA tidak masuk perhitungan.
 */
@Injectable()
export class DashboardService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly config: ConfigService<Env, true>,
    private readonly storage: FileStorageService,
  ) {}

  private today(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: this.config.get('APP_TIMEZONE', { infer: true }),
    }).format(new Date());
  }

  private range(query: DashboardQuery): { from: string; to: string } {
    const to = query.to ?? this.today();
    const from =
      query.from ??
      new Date(new Date(`${to}T00:00:00Z`).getTime() - (DEFAULT_RANGE_DAYS - 1) * 86_400_000)
        .toISOString()
        .slice(0, 10);
    return { from, to };
  }

  private filters(query: DashboardQuery, from: string, to: string): SQL[] {
    return [
      isNotNull(dailyCellChecks.submittedAt),
      inArray(checklistItems.result, ['OK', 'NOT_OK']),
      gte(dailyChecklists.checklistDate, from),
      lte(dailyChecklists.checklistDate, to),
      ...(query.factory ? [eq(factories.name, query.factory)] : []),
      ...(query.area ? [eq(checklistItems.area, query.area)] : []),
      ...(query.cell ? [eq(cells.number, query.cell)] : []),
      ...(query.rqc ? [eq(users.nik, query.rqc)] : []),
    ];
  }

  /** Point yang dihitung dashboard (sudah terfilter), dipakai untuk peringkat dan pilihan filter. */
  private scoped(query: DashboardQuery, from: string, to: string) {
    return this.db
      .select({
        itemId: checklistItems.id,
        title: checklistItems.title,
        area: checklistItems.area,
        process: checklistItems.process,
        result: checklistItems.result,
        factory: sql<string>`${factories.name}`.as('factory'),
        cell: cells.number,
        nik: users.nik,
        rqc: sql<string>`${users.name}`.as('rqc'),
      })
      .from(checklistItems)
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(and(...this.filters(query, from, to)))
      .as('scoped');
  }

  private async cellOptions(query: DashboardQuery, from: string, to: string): Promise<number[]> {
    const s = this.scoped({ ...query, cell: undefined }, from, to);
    const rows = await this.db
      .select({ cell: s.cell })
      .from(s)
      .groupBy(s.cell)
      .orderBy(asc(s.cell));
    return rows.map((row) => row.cell);
  }

  private async rqcOptions(query: DashboardQuery, from: string, to: string) {
    const s = this.scoped({ ...query, rqc: undefined }, from, to);
    return this.db
      .select({ nik: s.nik, name: s.rqc })
      .from(s)
      .groupBy(s.nik, s.rqc)
      .orderBy(asc(s.rqc));
  }

  /** Top 5 dengan Not OK terbanyak (seri: persentase Not OK lebih tinggi, lalu nama). */
  private async top(query: DashboardQuery, from: string, to: string): Promise<DashboardTopDto> {
    const s = this.scoped(query, from, to);
    const ok = sql<number>`count(*) filter (where ${s.result} = 'OK')`.mapWith(Number);
    const notOk = sql<number>`count(*) filter (where ${s.result} = 'NOT_OK')`.mapWith(Number);
    const order = [desc(notOk), desc(sql`${notOk}::float / count(*)`)];
    const toRank = (rows: { name: string; detail: string; ok: number; notOk: number }[]) =>
      rows
        .filter((row) => row.notOk > 0)
        .map((row): DashboardRankDto => ({
          name: row.name,
          detail: row.detail,
          ...toCounts(row.ok, row.notOk),
        }));

    const cellName = sql<string>`${s.factory} || ' · Cell ' || lpad(${s.cell}::text, 2, '0')`;
    const pointDetail = sql<string>`${s.area} || ' · ' || coalesce(nullif(${s.process}, ''), ${NO_PROCESS}::text)`;

    const [factoryRows, cellRows, pointRows, rqcRows] = await Promise.all([
      this.db
        .select({ name: s.factory, detail: sql<string>`''`, ok, notOk })
        .from(s)
        .groupBy(s.factory)
        .orderBy(...order, asc(s.factory))
        .limit(5),
      this.db
        .select({ name: cellName, detail: sql<string>`''`, ok, notOk })
        .from(s)
        .groupBy(s.factory, s.cell)
        .orderBy(...order, asc(s.factory), asc(s.cell))
        .limit(5),
      this.db
        .select({ name: s.title, detail: pointDetail, ok, notOk })
        .from(s)
        .groupBy(s.title, s.area, s.process)
        .orderBy(...order, asc(s.title))
        .limit(5),
      this.db
        .select({ name: s.rqc, detail: s.nik, ok, notOk })
        .from(s)
        .groupBy(s.rqc, s.nik)
        .orderBy(...order, asc(s.rqc))
        .limit(5),
    ]);

    return {
      factories: toRank(factoryRows),
      cells: toRank(cellRows),
      points: toRank(pointRows),
      rqcs: toRank(rqcRows),
    };
  }

  private async distributions(
    query: DashboardQuery,
    from: string,
    to: string,
  ): Promise<{ factoryStats: DashboardRankDto[]; defects: DashboardDefectDto[] }> {
    const s = this.scoped(query, from, to);
    const ok = sql<number>`count(*) filter (where ${s.result} = 'OK')`.mapWith(Number);
    const notOk = sql<number>`count(*) filter (where ${s.result} = 'NOT_OK')`.mapWith(Number);
    const [factoryRows, checkingRow, defectRows] = await Promise.all([
      this.db
        .select({ name: s.factory, detail: sql<string>`''`, ok, notOk })
        .from(s)
        .groupBy(s.factory)
        .orderBy(asc(s.factory)),
      this.db
        .select({ value: sql<number>`count(*)`.mapWith(Number) })
        .from(s)
        .where(eq(s.result, 'NOT_OK')),
      this.db
        .select({
          name: validationFindings.defectName,
          qty: sql<number>`coalesce(sum(${validationFindings.qty}), 0)`.mapWith(Number),
          checklistCount: sql<number>`count(distinct ${s.itemId})`.mapWith(Number),
        })
        .from(s)
        .innerJoin(validationFindings, eq(validationFindings.checklistItemId, s.itemId))
        .where(eq(s.result, 'NOT_OK'))
        .groupBy(validationFindings.defectName)
        .orderBy(
          desc(sql`coalesce(sum(${validationFindings.qty}), 0)`),
          asc(validationFindings.defectName),
        )
        .limit(5),
    ]);
    const checkedNotOk = checkingRow[0]?.value ?? 0;

    return {
      factoryStats: factoryRows.map((row) => ({
        name: row.name,
        detail: row.detail,
        ...toCounts(row.ok, row.notOk),
      })),
      defects: defectRows.map((row) => ({
        name: row.name,
        qty: row.qty,
        checklistCount: row.checklistCount,
        rate: pct(row.qty, checkedNotOk),
      })),
    };
  }

  async overview(query: DashboardQuery): Promise<DashboardOverviewDto> {
    const { from, to } = this.range(query);

    const rows = await this.db
      .select({
        area: checklistItems.area,
        process: checklistItems.process,
        title: checklistItems.title,
        type: checklistItems.type,
        result: checklistItems.result,
        count: count(),
      })
      .from(checklistItems)
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(and(...this.filters(query, from, to)))
      .groupBy(
        checklistItems.area,
        checklistItems.process,
        checklistItems.title,
        checklistItems.type,
        checklistItems.result,
      );

    const areas = new Map<
      string,
      Map<string, Map<string, { type: string; ok: number; notOk: number }>>
    >();
    for (const row of rows) {
      const processName = row.process || NO_PROCESS;
      const processes = areas.get(row.area) ?? new Map();
      const points = processes.get(processName) ?? new Map();
      const point = points.get(row.title) ?? { type: row.type, ok: 0, notOk: 0 };
      if (row.result === 'OK') point.ok += Number(row.count);
      else point.notOk += Number(row.count);
      points.set(row.title, point);
      processes.set(processName, points);
      areas.set(row.area, processes);
    }

    let totalOk = 0;
    let totalNotOk = 0;
    const areaList: DashboardAreaDto[] = [...areas.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([areaName, processes]) => {
        let areaOk = 0;
        let areaNotOk = 0;
        const processList: DashboardProcessDto[] = [...processes.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([processName, points]) => {
            let ok = 0;
            let notOk = 0;
            const pointList: DashboardPointDto[] = [...points.entries()].map(([title, value]) => {
              ok += value.ok;
              notOk += value.notOk;
              return {
                title,
                type: value.type as DashboardPointDto['type'],
                ...toCounts(value.ok, value.notOk),
              };
            });
            areaOk += ok;
            areaNotOk += notOk;
            return { name: processName, ...toCounts(ok, notOk), points: pointList };
          });
        totalOk += areaOk;
        totalNotOk += areaNotOk;
        return { name: areaName, ...toCounts(areaOk, areaNotOk), processes: processList };
      });

    const factoryRows = await this.db
      .select({ name: factories.name })
      .from(factories)
      .orderBy(asc(factories.name));

    const [top, cellOptions, rqcOptions, distributions] = await Promise.all([
      this.top(query, from, to),
      this.cellOptions(query, from, to),
      this.rqcOptions(query, from, to),
      this.distributions(query, from, to),
    ]);

    return {
      from,
      to,
      factory: query.factory ?? '',
      cell: query.cell ? String(query.cell) : '',
      rqc: query.rqc ?? '',
      factories: factoryRows.map((row) => row.name),
      cellOptions,
      rqcOptions,
      top,
      ...distributions,
      summary: toCounts(totalOk, totalNotOk),
      areas: areaList,
    };
  }

  /** Detail Checklist: siapa, kapan, dan di mana sebuah point bernilai OK / NOT OK. */
  async rows(query: DashboardRowsQuery): Promise<DashboardChecklistRowDto[]> {
    const { from, to } = this.range(query);

    const rows = await this.db
      .select({
        itemId: checklistItems.id,
        date: dailyChecklists.checklistDate,
        startTime: checklistItems.startTime,
        endTime: checklistItems.endTime,
        factory: sql<string>`${factories.name}`.as('factory'),
        cell: cells.number,
        nik: users.nik,
        rqc: sql<string>`${users.name}`.as('rqc'),
        result: checklistItems.result,
      })
      .from(checklistItems)
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(
        and(
          ...this.filters(query, from, to),
          eq(checklistItems.area, query.area),
          eq(checklistItems.process, query.process === NO_PROCESS ? '' : query.process),
          eq(checklistItems.title, query.title),
          eq(checklistItems.result, query.result),
        ),
      )
      .orderBy(
        desc(dailyChecklists.checklistDate),
        asc(checklistItems.startTime),
        asc(cells.number),
      )
      .limit(500);

    return rows.map((row) => ({
      itemId: row.itemId,
      date: row.date,
      time: `${row.startTime}–${row.endTime}`,
      factory: row.factory,
      cell: `Cell ${String(row.cell).padStart(2, '0')}`,
      nik: row.nik,
      rqc: row.rqc,
      result: row.result as 'OK' | 'NOT_OK',
    }));
  }

  async finding(itemId: string): Promise<DashboardFindingDto> {
    const [item] = await this.db
      .select({
        id: checklistItems.id,
        area: checklistItems.area,
        process: checklistItems.process,
        title: checklistItems.title,
        result: checklistItems.result,
        remarks: checklistItems.remarks,
        submittedAt: dailyCellChecks.submittedAt,
      })
      .from(checklistItems)
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .where(eq(checklistItems.id, itemId));
    // Cell yang belum dikirim belum final dan tidak ditampilkan.
    if (!item?.submittedAt) throw new NotFoundException('Point tidak ditemukan');

    const findings = await this.db
      .select()
      .from(validationFindings)
      .where(eq(validationFindings.checklistItemId, itemId))
      .orderBy(asc(validationFindings.createdAt));
    const photos = findings.length
      ? await this.db
          .select({ id: defectPhotos.id, findingId: defectPhotos.validationFindingId })
          .from(defectPhotos)
          .where(
            inArray(
              defectPhotos.validationFindingId,
              findings.map((finding) => finding.id),
            ),
          )
          .orderBy(asc(defectPhotos.createdAt))
      : [];

    return {
      itemId: item.id,
      area: item.area,
      process: item.process || NO_PROCESS,
      title: item.title,
      result: item.result,
      remarks: item.remarks,
      findings: findings.map((finding) => ({
        id: finding.id,
        defectName: finding.defectName,
        qty: finding.qty,
        photos: photos.filter((photo) => photo.findingId === finding.id).map(({ id }) => ({ id })),
      })),
    };
  }

  async openPhoto(photoId: string) {
    const [photo] = await this.db
      .select({
        storageKey: defectPhotos.storageKey,
        mimeType: defectPhotos.mimeType,
        submittedAt: dailyCellChecks.submittedAt,
      })
      .from(defectPhotos)
      .innerJoin(validationFindings, eq(validationFindings.id, defectPhotos.validationFindingId))
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .where(eq(defectPhotos.id, photoId));
    if (!photo?.submittedAt) throw new NotFoundException('Foto tidak ditemukan');

    return { stream: await this.storage.open(photo.storageKey), mimeType: photo.mimeType };
  }
}
