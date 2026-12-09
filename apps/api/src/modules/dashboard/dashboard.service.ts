import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DashboardAreaDto,
  DashboardChecklistRowDto,
  DashboardCounts,
  DashboardFindingDto,
  DashboardOverviewDto,
  DashboardPointDto,
  DashboardProcessDto,
} from '@rqc/shared';
import type { DashboardQuery, DashboardRowsQuery } from '@rqc/validation';
import { and, asc, count, desc, eq, gte, inArray, isNotNull, lte, type SQL } from 'drizzle-orm';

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
    ];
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

    return {
      from,
      to,
      factory: query.factory ?? '',
      factories: factoryRows.map((row) => row.name),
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
        factory: factories.name,
        cell: cells.number,
        nik: users.nik,
        rqc: users.name,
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
