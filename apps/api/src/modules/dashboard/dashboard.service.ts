import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DashboardAreaDto,
  DashboardChecklistOccurrenceDto,
  DashboardChecklistSummaryDto,
  DashboardChecklistRowDto,
  DashboardCounts,
  DashboardFactoryAreaDto,
  DashboardFindingDto,
  DashboardOverviewDto,
  DashboardContributionDto,
  DashboardPointDto,
  DashboardProcessDetailDto,
  DashboardProcessDto,
} from '@rqc/shared';
import type {
  DashboardChecklistItemsQuery,
  DashboardChecklistsQuery,
  DashboardQuery,
  DashboardRowsQuery,
} from '@rqc/validation';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import type { Env } from '../../config/env.validation.js';
import { DRIZZLE, type Database } from '../../database/database.provider.js';
import {
  cells,
  checklistItems,
  checklistItemPhotos,
  dailyCellChecks,
  dailyChecklists,
  defectPhotos,
  factories,
  users,
  validationFindings,
} from '../../database/schema/index.js';
import { FileStorageService } from '../file-storage/file-storage.service.js';

const VALIDATION_SAMPLE_PCS = 10;
const NO_PROCESS = 'Lainnya';

const pct = (part: number, total: number) =>
  total === 0 ? 0 : Math.round(((part / total) * 100 + Number.EPSILON) * 100) / 100;

export function toCounts(ok: number, notOk: number): DashboardCounts {
  const total = ok + notOk;
  if (total === 0) return { ok, notOk, total, okPct: 0, notOkPct: 0 };
  const okPct = pct(ok, total);
  const notOkPct = Math.round((100 - okPct + Number.EPSILON) * 100) / 100;
  return { ok, notOk, total, okPct, notOkPct };
}

/**
 * Dashboard membaca isian yang sudah tersimpan dari semua Cell, termasuk yang
 * belum dikirim. NA tidak masuk perhitungan.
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
    const from = query.from ?? to;
    return { from, to };
  }

  private effectiveModelSql() {
    return sql<string>`coalesce(nullif(${dailyCellChecks.areaModels} ->> ${checklistItems.area}, ''), ${dailyCellChecks.model})`;
  }

  private modelMatches(model: string): SQL {
    return sql`exists (
      select 1
      from unnest(string_to_array(${this.effectiveModelSql()}, ',')) as m(val)
      where btrim(m.val) = ${model}
    )`;
  }

  private sectionFilter(section: DashboardQuery['section']): SQL[] {
    if (!section) return [];
    if (section === 'INHOUSE') {
      return [
        or(
          eq(users.building, 'Inhouse'),
          inArray(dailyChecklists.checklistType, [
            'INHOUSE_NOSEW',
            'INHOUSE_PRINTING',
            'INHOUSE_HF_WELDING',
          ]),
        )!,
      ];
    }
    if (section === 'INCOMING_MATERIAL') return [eq(users.building, 'Incoming Material')];
    if (section === 'CUT_TO_BOX') {
      return [
        eq(dailyChecklists.checklistType, 'CUT_TO_BOX'),
        ne(users.building, 'Inhouse'),
        ne(users.building, 'Incoming Material'),
      ];
    }
    return [eq(dailyChecklists.checklistType, section)];
  }

  private filters(query: DashboardQuery, from: string, to: string): SQL[] {
    return [
      inArray(checklistItems.result, ['OK', 'NOT_OK']),
      gte(dailyChecklists.checklistDate, from),
      lte(dailyChecklists.checklistDate, to),
      ...this.sectionFilter(query.section),
      ...(query.factory ? [eq(factories.name, query.factory)] : []),
      ...(query.area ? [eq(checklistItems.area, query.area)] : []),
      ...(query.cell ? [eq(cells.number, query.cell)] : []),
      ...(query.rqc ? [eq(users.nik, query.rqc)] : []),
      ...(query.model ? [this.modelMatches(query.model)] : []),
      ...(query.result ? [eq(checklistItems.result, query.result)] : []),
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
        type: checklistItems.type,
        result: checklistItems.result,
        factory: sql<string>`${factories.name}`.as('factory'),
        cell: cells.number,
        nik: users.nik,
        rqc: sql<string>`${users.name}`.as('rqc'),
        model: this.effectiveModelSql().as('model'),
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

  private async factoryOptions(query: DashboardQuery, from: string, to: string): Promise<string[]> {
    const s = this.scoped({ ...query, factory: undefined }, from, to);
    const rows = await this.db
      .select({ name: s.factory })
      .from(s)
      .groupBy(s.factory)
      .orderBy(asc(s.factory));
    return rows.map((row) => row.name);
  }

  private async areaOptions(query: DashboardQuery, from: string, to: string): Promise<string[]> {
    const s = this.scoped({ ...query, area: undefined }, from, to);
    const rows = await this.db
      .select({ name: s.area })
      .from(s)
      .groupBy(s.area)
      .orderBy(asc(s.area));
    return rows.map((row) => row.name);
  }

  private async modelOptions(query: DashboardQuery, from: string, to: string): Promise<string[]> {
    const s = this.scoped({ ...query, model: undefined }, from, to);
    const rows = await this.db
      .select({ model: s.model })
      .from(s)
      .where(sql`btrim(${s.model}) <> ''`)
      .groupBy(s.model);
    const unique = new Set<string>();
    for (const row of rows) {
      for (const part of row.model.split(',')) {
        const trimmed = part.trim();
        if (trimmed) unique.add(trimmed);
      }
    }
    return [...unique].sort((a, b) => a.localeCompare(b));
  }

  private async rqcOptions(query: DashboardQuery, from: string, to: string) {
    const s = this.scoped({ ...query, rqc: undefined }, from, to);
    return this.db
      .select({ nik: s.nik, name: s.rqc })
      .from(s)
      .groupBy(s.nik, s.rqc)
      .orderBy(asc(s.rqc));
  }

  private async distributions(
    query: DashboardQuery,
    from: string,
    to: string,
  ): Promise<{ processDetails: DashboardProcessDetailDto[] }> {
    const s = this.scoped(query, from, to);
    const validationScope = this.scoped({ ...query, result: undefined }, from, to);
    const ok = sql<number>`count(*) filter (where ${s.result} = 'OK')`.mapWith(Number);
    const notOk = sql<number>`count(*) filter (where ${s.result} = 'NOT_OK')`.mapWith(Number);
    const [processRows, validationRows, defectRows] = await Promise.all([
      this.db
        .select({ area: s.area, process: s.process, ok, notOk })
        .from(s)
        .groupBy(s.area, s.process)
        .orderBy(asc(s.area), asc(s.process)),
      this.db
        .select({
          area: validationScope.area,
          process: validationScope.process,
          validationCount: count(),
        })
        .from(validationScope)
        .where(eq(validationScope.type, 'VALIDATION'))
        .groupBy(validationScope.area, validationScope.process),
      this.db
        .select({
          area: s.area,
          process: s.process,
          name: validationFindings.defectName,
          qty: sql<number>`coalesce(sum(${validationFindings.qty}), 0)`.mapWith(Number),
          checklistCount: sql<number>`count(distinct ${s.itemId})`.mapWith(Number),
        })
        .from(s)
        .innerJoin(validationFindings, eq(validationFindings.checklistItemId, s.itemId))
        .where(and(eq(s.result, 'NOT_OK'), sql`trim(${validationFindings.defectName}) <> ''`))
        .groupBy(s.area, s.process, validationFindings.defectName)
        .orderBy(asc(s.area), asc(s.process), asc(validationFindings.defectName)),
    ]);
    const defectsByProcess = new Map<string, DashboardProcessDetailDto['defects']>();
    for (const defect of defectRows) {
      const process = defect.process || NO_PROCESS;
      const key = `${defect.area}\u0000${process}`;
      const defects = defectsByProcess.get(key) ?? [];
      defects.push({
        name: defect.name,
        qty: defect.qty,
        checklistCount: defect.checklistCount,
      });
      defectsByProcess.set(key, defects);
    }
    const checkingByProcess = new Map<string, number>();
    for (const row of validationRows) {
      const process = row.process || NO_PROCESS;
      const key = `${row.area}\u0000${process}`;
      checkingByProcess.set(
        key,
        (checkingByProcess.get(key) ?? 0) + Number(row.validationCount) * VALIDATION_SAMPLE_PCS,
      );
    }

    const detailMap = new Map<
      string,
      { area: string; process: string; ok: number; notOk: number }
    >();
    for (const row of processRows) {
      const process = row.process || NO_PROCESS;
      const key = `${row.area}\u0000${process}`;
      const existing = detailMap.get(key) ?? {
        area: row.area,
        process,
        ok: 0,
        notOk: 0,
      };
      existing.ok += row.ok;
      existing.notOk += row.notOk;
      detailMap.set(key, existing);
    }
    for (const row of validationRows) {
      const process = row.process || NO_PROCESS;
      const key = `${row.area}\u0000${process}`;
      if (!detailMap.has(key)) {
        detailMap.set(key, { area: row.area, process, ok: 0, notOk: 0 });
      }
    }

    return {
      processDetails: [...detailMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, row]) => ({
          area: row.area,
          process: row.process,
          ...toCounts(row.ok, row.notOk),
          checkingQty: checkingByProcess.get(key) ?? 0,
          defects: defectsByProcess.get(key) ?? [],
        })),
    };
  }

  private async contributions(
    query: DashboardQuery,
    from: string,
    to: string,
  ): Promise<{
    factoryContributions: DashboardContributionDto[];
    areaContributions: DashboardContributionDto[];
    factoryAreas: DashboardFactoryAreaDto[];
  }> {
    const s = this.scoped({ ...query, result: undefined }, from, to);
    const ok = sql<number>`count(*) filter (where ${s.result} = 'OK')`.mapWith(Number);
    const notOk = sql<number>`count(*) filter (where ${s.result} = 'NOT_OK')`.mapWith(Number);
    const [factoryRows, areaRows, factoryAreaRows] = await Promise.all([
      this.db
        .select({
          name: s.factory,
          ok,
          notOk,
        })
        .from(s)
        .groupBy(s.factory)
        .orderBy(asc(s.factory)),
      this.db
        .select({
          name: s.area,
          ok,
          notOk,
        })
        .from(s)
        .groupBy(s.area)
        .orderBy(asc(s.area)),
      this.db
        .select({
          factory: s.factory,
          area: s.area,
          ok,
          notOk,
        })
        .from(s)
        .groupBy(s.factory, s.area)
        .orderBy(asc(s.factory), asc(s.area)),
    ]);

    const toMetricRow = (
      row: { name: string; ok: number; notOk: number },
      totalInput: number,
    ): DashboardContributionDto => {
      const counts = toCounts(row.ok, row.notOk);
      return {
        name: row.name,
        count: counts.total,
        percentage: pct(counts.total, totalInput),
        ...counts,
      };
    };

    const totalFactory = factoryRows.reduce((sum, row) => sum + row.ok + row.notOk, 0);
    const totalArea = areaRows.reduce((sum, row) => sum + row.ok + row.notOk, 0);

    const areasByFactory = new Map<string, DashboardContributionDto[]>();
    for (const row of factoryAreaRows) {
      const list = areasByFactory.get(row.factory) ?? [];
      list.push(toMetricRow({ name: row.area, ok: row.ok, notOk: row.notOk }, totalArea));
      areasByFactory.set(row.factory, list);
    }

    const factoryAreas: DashboardFactoryAreaDto[] = [...areasByFactory.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([factory, areas]) => ({
        factory,
        areas: areas.sort(
          (a, b) => b.notOkPct - a.notOkPct || b.notOk - a.notOk || a.name.localeCompare(b.name),
        ),
      }));

    return {
      factoryContributions: factoryRows.map((row) => toMetricRow(row, totalFactory)),
      areaContributions: areaRows
        .map((row) => toMetricRow(row, totalArea))
        .sort((a, b) => b.notOkPct - a.notOkPct || b.notOk - a.notOk || a.name.localeCompare(b.name)),
      factoryAreas,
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

    const [
      summaryRows,
      factoryOptions,
      cellOptions,
      areaOptions,
      modelOptions,
      rqcOptions,
      distributions,
      contributions,
    ] = await Promise.all([
      query.result
        ? this.db
            .select({
              result: checklistItems.result,
              count: count(),
            })
            .from(checklistItems)
            .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
            .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
            .innerJoin(users, eq(users.id, dailyChecklists.userId))
            .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
            .innerJoin(factories, eq(factories.id, cells.factoryId))
            .where(and(...this.filters({ ...query, result: undefined }, from, to)))
            .groupBy(checklistItems.result)
        : Promise.resolve(null),
      this.factoryOptions(query, from, to),
      this.cellOptions(query, from, to),
      this.areaOptions(query, from, to),
      this.modelOptions(query, from, to),
      this.rqcOptions(query, from, to),
      this.distributions(query, from, to),
      this.contributions(query, from, to),
    ]);

    let summaryOk = summaryRows ? 0 : totalOk;
    let summaryNotOk = summaryRows ? 0 : totalNotOk;
    if (summaryRows) {
      for (const row of summaryRows) {
        if (row.result === 'OK') summaryOk += Number(row.count);
        else if (row.result === 'NOT_OK') summaryNotOk += Number(row.count);
      }
    }

    return {
      from,
      to,
      factory: query.factory ?? '',
      area: query.area ?? '',
      cell: query.cell ? String(query.cell) : '',
      rqc: query.rqc ?? '',
      model: query.model ?? '',
      result: query.result ?? '',
      factories: factoryOptions,
      cellOptions,
      areaOptions,
      modelOptions,
      rqcOptions,
      ...distributions,
      ...contributions,
      summary: toCounts(summaryOk, summaryNotOk),
      areas: areaList,
    };
  }

  async checklists(query: DashboardChecklistsQuery): Promise<DashboardChecklistSummaryDto[]> {
    const { from, to } = this.range(query);
    const defectItems = query.defect
      ? this.db
          .select({ id: checklistItems.id })
          .from(checklistItems)
          .innerJoin(validationFindings, eq(validationFindings.checklistItemId, checklistItems.id))
          .where(eq(validationFindings.defectName, query.defect))
      : undefined;
    const where = and(
      gte(dailyChecklists.checklistDate, from),
      lte(dailyChecklists.checklistDate, to),
      ...this.sectionFilter(query.section),
      query.factory ? eq(factories.name, query.factory) : undefined,
      query.area ? eq(checklistItems.area, query.area) : undefined,
      query.cell ? eq(cells.number, query.cell) : undefined,
      query.rqc ? eq(users.nik, query.rqc) : undefined,
      query.model ? this.modelMatches(query.model) : undefined,
      query.result ? eq(checklistItems.result, query.result) : undefined,
      defectItems ? inArray(checklistItems.id, defectItems) : undefined,
    );
    const tally = (result: 'OK' | 'NOT_OK' | 'NA') =>
      sql<number>`count(*) filter (where ${checklistItems.result} = ${result})::int`;
    const ok = tally('OK');
    const notOk = tally('NOT_OK');
    const na = tally('NA');
    const pending = sql<number>`count(*) filter (where ${checklistItems.result} is null)::int`;
    const total = sql<number>`count(*)::int`;
    const rows = await this.db
      .select({
        area: checklistItems.area,
        process: checklistItems.process,
        title: checklistItems.title,
        ok,
        notOk,
        na,
        pending,
        total,
      })
      .from(checklistItems)
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(where)
      .groupBy(checklistItems.area, checklistItems.process, checklistItems.title)
      .having(
        query.result
          ? sql`count(*) filter (where ${checklistItems.result} = ${query.result}) > 0`
          : undefined,
      )
      .orderBy(asc(checklistItems.area), asc(checklistItems.process), asc(checklistItems.title));

    return rows.map((row) => ({ ...row, process: row.process || NO_PROCESS }));
  }

  async checklistItems(
    query: DashboardChecklistItemsQuery,
  ): Promise<DashboardChecklistOccurrenceDto[]> {
    const { from, to } = this.range(query);
    const defectItems = query.defect
      ? this.db
          .select({ id: checklistItems.id })
          .from(checklistItems)
          .innerJoin(validationFindings, eq(validationFindings.checklistItemId, checklistItems.id))
          .where(eq(validationFindings.defectName, query.defect))
      : undefined;
    const items = await this.db
      .select({
        id: checklistItems.id,
        startTime: checklistItems.startTime,
        endTime: checklistItems.endTime,
        date: dailyChecklists.checklistDate,
        factory: factories.name,
        cell: cells.number,
        nik: users.nik,
        rqc: users.name,
        result: checklistItems.result,
        remarks: checklistItems.remarks,
        supervisor: checklistItems.supervisor,
        improvementNotes: checklistItems.improvementNotes,
      })
      .from(checklistItems)
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(users, eq(users.id, dailyChecklists.userId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(
        and(
          gte(dailyChecklists.checklistDate, from),
          lte(dailyChecklists.checklistDate, to),
          ...this.sectionFilter(query.section),
          query.factory ? eq(factories.name, query.factory) : undefined,
          eq(checklistItems.area, query.area),
          eq(checklistItems.process, query.process === NO_PROCESS ? '' : query.process),
          eq(checklistItems.title, query.title),
          query.cell ? eq(cells.number, query.cell) : undefined,
          query.rqc ? eq(users.nik, query.rqc) : undefined,
          query.model ? this.modelMatches(query.model) : undefined,
          query.result ? eq(checklistItems.result, query.result) : undefined,
          defectItems ? inArray(checklistItems.id, defectItems) : undefined,
        ),
      )
      .orderBy(
        desc(dailyChecklists.checklistDate),
        asc(factories.name),
        asc(cells.number),
        asc(checklistItems.startTime),
      );
    if (items.length === 0) return [];

    const findings = await this.db
      .select({
        id: validationFindings.id,
        itemId: validationFindings.checklistItemId,
        name: validationFindings.defectName,
        qty: validationFindings.qty,
        improvementNotes: validationFindings.improvementNotes,
      })
      .from(validationFindings)
      .where(inArray(validationFindings.checklistItemId, items.map((item) => item.id)))
      .orderBy(asc(validationFindings.createdAt));
    const photos = findings.length
      ? await this.db
          .select({
            id: defectPhotos.id,
            findingId: defectPhotos.validationFindingId,
            kind: defectPhotos.kind,
          })
          .from(defectPhotos)
          .where(inArray(defectPhotos.validationFindingId, findings.map((finding) => finding.id)))
          .orderBy(asc(defectPhotos.createdAt))
      : [];
    const photosByFinding = new Map<string, { id: string }[]>();
    const improvementByFinding = new Map<string, { id: string }[]>();
    for (const photo of photos) {
      const target = photo.kind === 'IMPROVEMENT' ? improvementByFinding : photosByFinding;
      const current = target.get(photo.findingId) ?? [];
      current.push({ id: photo.id });
      target.set(photo.findingId, current);
    }
    const itemPhotos = await this.db
      .select({
        id: checklistItemPhotos.id,
        itemId: checklistItemPhotos.checklistItemId,
        kind: checklistItemPhotos.kind,
      })
      .from(checklistItemPhotos)
      .where(inArray(checklistItemPhotos.checklistItemId, items.map((item) => item.id)))
      .orderBy(asc(checklistItemPhotos.createdAt));
    const photosByItem = new Map<string, { id: string }[]>();
    const improvementByItem = new Map<string, { id: string }[]>();
    for (const photo of itemPhotos) {
      const target = photo.kind === 'IMPROVEMENT' ? improvementByItem : photosByItem;
      const current = target.get(photo.itemId) ?? [];
      current.push({ id: photo.id });
      target.set(photo.itemId, current);
    }
    const findingsByItem = new Map<string, DashboardChecklistOccurrenceDto['defects']>();
    for (const finding of findings) {
      const current = findingsByItem.get(finding.itemId) ?? [];
      current.push({
        id: finding.id,
        name: finding.name,
        qty: finding.qty,
        improvementNotes: finding.improvementNotes,
        photos: photosByFinding.get(finding.id) ?? [],
        improvementPhotos: improvementByFinding.get(finding.id) ?? [],
      });
      findingsByItem.set(finding.itemId, current);
    }

    return items.map((item) => ({
      id: item.id,
      date: item.date,
      time: `${item.startTime}–${item.endTime}`,
      factory: item.factory,
      cell: `Cell ${String(item.cell).padStart(2, '0')}`,
      nik: item.nik,
      rqc: item.rqc,
      result: item.result as DashboardChecklistOccurrenceDto['result'],
      remarks: item.remarks,
      supervisor: item.supervisor,
      improvementNotes: item.improvementNotes,
      photos: photosByItem.get(item.id) ?? [],
      improvementPhotos: improvementByItem.get(item.id) ?? [],
      defects: findingsByItem.get(item.id) ?? [],
    }));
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
        improvementNotes: checklistItems.improvementNotes,
      })
      .from(checklistItems)
      .where(eq(checklistItems.id, itemId));
    if (!item) throw new NotFoundException('Point tidak ditemukan');

    const findings = await this.db
      .select()
      .from(validationFindings)
      .where(eq(validationFindings.checklistItemId, itemId))
      .orderBy(asc(validationFindings.createdAt));
    const photos = findings.length
      ? await this.db
          .select({
            id: defectPhotos.id,
            findingId: defectPhotos.validationFindingId,
            kind: defectPhotos.kind,
          })
          .from(defectPhotos)
          .where(
            inArray(
              defectPhotos.validationFindingId,
              findings.map((finding) => finding.id),
            ),
          )
          .orderBy(asc(defectPhotos.createdAt))
      : [];
    const itemPhotos = await this.db
      .select({ id: checklistItemPhotos.id, kind: checklistItemPhotos.kind })
      .from(checklistItemPhotos)
      .where(eq(checklistItemPhotos.checklistItemId, itemId))
      .orderBy(asc(checklistItemPhotos.createdAt));

    return {
      itemId: item.id,
      area: item.area,
      process: item.process || NO_PROCESS,
      title: item.title,
      result: item.result,
      remarks: item.remarks,
      improvementNotes: item.improvementNotes,
      photos: itemPhotos.filter((p) => p.kind !== 'IMPROVEMENT').map(({ id }) => ({ id })),
      improvementPhotos: itemPhotos
        .filter((p) => p.kind === 'IMPROVEMENT')
        .map(({ id }) => ({ id })),
      findings: findings.map((finding) => {
        const findingPhotos = photos.filter((photo) => photo.findingId === finding.id);
        return {
          id: finding.id,
          defectName: finding.defectName,
          qty: finding.qty,
          improvementNotes: finding.improvementNotes,
          photos: findingPhotos.filter((p) => p.kind !== 'IMPROVEMENT').map(({ id }) => ({ id })),
          improvementPhotos: findingPhotos
            .filter((p) => p.kind === 'IMPROVEMENT')
            .map(({ id }) => ({ id })),
        };
      }),
    };
  }

  async openPhoto(photoId: string) {
    const [itemPhoto] = await this.db
      .select({
        storageKey: checklistItemPhotos.storageKey,
        mimeType: checklistItemPhotos.mimeType,
      })
      .from(checklistItemPhotos)
      .where(eq(checklistItemPhotos.id, photoId));
    if (itemPhoto) {
      return {
        stream: await this.storage.open(itemPhoto.storageKey),
        mimeType: itemPhoto.mimeType,
      };
    }

    const [photo] = await this.db
      .select({
        storageKey: defectPhotos.storageKey,
        mimeType: defectPhotos.mimeType,
      })
      .from(defectPhotos)
      .innerJoin(validationFindings, eq(validationFindings.id, defectPhotos.validationFindingId))
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .where(eq(defectPhotos.id, photoId));
    if (!photo) throw new NotFoundException('Foto tidak ditemukan');

    return { stream: await this.storage.open(photo.storageKey), mimeType: photo.mimeType };
  }
}
