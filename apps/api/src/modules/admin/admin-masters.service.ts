import { randomBytes } from 'node:crypto';

import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  DefectMasterDto,
  DefectOptionDto,
  ImportResultDto,
  PoMasterDto,
  PointMasterDto,
  UserMasterDto,
} from '@rqc/shared';
import type {
  AdminListQuery,
  DefectMasterInput,
  ImportQuery,
  PoFacetQuery,
  PoListQuery,
  PoMasterInput,
  PointInput,
  UserCreateInput,
  UserUpdateInput,
} from '@rqc/validation';
import { ConfigService } from '@nestjs/config';
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';

import type { Env } from '../../config/env.validation.js';
import { PaginatedResult } from '../../common/paginated-result.js';
import { DRIZZLE, type Database } from '../../database/database.provider.js';
import {
  activities,
  activitySchedules,
  checklistItems,
  dailyChecklists,
  defectMasters,
  poMasters,
  sessions,
  users,
} from '../../database/schema/index.js';
import { hashPassword } from '../auth/password.js';
import { toCsv } from './csv.js';
import { syncDraftCells } from './sync-drafts.js';
import { parseTabular } from './tabular.js';
import { toXlsx } from './xlsx.js';

const BATCH = 1_000;

/** Kode error PostgreSQL bisa ada di error itu sendiri atau di `cause` (dibungkus drizzle). */
function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string; cause?: { code?: string } })?.code;
  const causeCode = (error as { cause?: { code?: string } })?.cause?.code;
  return code === '23505' || causeCode === '23505';
}

async function guardUnique<T>(action: () => Promise<T>, message: string): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictException(message);
    throw error;
  }
}

const like = (q: string) => `%${q.replace(/[%_\\]/g, '')}%`;

function toUpperMap(rows: Record<string, string>[]): Record<string, string>[] {
  return rows.map((row) => {
    const mapped: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) mapped[k.trim().toUpperCase()] = v.trim();
    return mapped;
  });
}

@Injectable()
export class AdminMastersService implements OnApplicationBootstrap {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // Database yang belum siap tidak boleh menggagalkan start API.
    try {
      await this.syncDrafts();
    } catch (error) {
      new Logger(AdminMastersService.name).warn(`Sinkronisasi checklist draft dilewati: ${error}`);
    }
  }

  private syncDrafts(): Promise<void> {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: this.config.get('APP_TIMEZONE', { infer: true }),
    }).format(new Date());
    return syncDraftCells(this.db, today);
  }

  // ---------- Users ----------

  async userList({
    q,
    page,
    limit,
    sortBy,
    sortOrder,
  }: AdminListQuery): Promise<PaginatedResult<UserMasterDto>> {
    const where = q
      ? or(
          ilike(users.nik, like(q)),
          ilike(users.name, like(q)),
          ilike(sql<string>`${users.role}::text`, like(q)),
          ilike(users.building, like(q)),
          ilike(users.area, like(q)),
          ilike(sql<string>`case when ${users.isActive} then 'aktif' else 'nonaktif' end`, like(q)),
        )
      : undefined;
    const sortColumn =
      sortBy === 'name'
        ? users.name
        : sortBy === 'role'
          ? users.role
          : sortBy === 'building'
            ? users.building
            : sortBy === 'area'
              ? users.area
              : sortBy === 'isActive'
                ? users.isActive
                : users.nik;
    const [total] = await this.db.select({ value: count() }).from(users).where(where);
    const items = await this.db
      .select({
        id: users.id,
        nik: users.nik,
        name: users.name,
        role: users.role,
        building: users.building,
        area: users.area,
        isActive: users.isActive,
      })
      .from(users)
      .where(where)
      .orderBy(sortOrder === 'desc' ? desc(sortColumn) : asc(sortColumn))
      .limit(limit)
      .offset((page - 1) * limit);
    return new PaginatedResult(items, page, limit, total?.value ?? 0);
  }

  async userCreate(input: UserCreateInput): Promise<UserMasterDto> {
    const passwordHash = await hashPassword(input.password);
    const [row] = await guardUnique(
      () =>
        this.db
          .insert(users)
          .values({
            nik: input.nik,
            name: input.name,
            role: input.role,
            building: input.building,
            area: input.area,
            isActive: input.isActive,
            passwordHash,
          })
          .returning({
            id: users.id,
            nik: users.nik,
            name: users.name,
            role: users.role,
            building: users.building,
            area: users.area,
            isActive: users.isActive,
          }),
      'NIK tersebut sudah terdaftar',
    );
    return row!;
  }

  async userUpdate(
    id: string,
    actorId: string,
    input: UserUpdateInput,
  ): Promise<UserMasterDto> {
    if (id === actorId && (input.role !== 'ADMIN' || !input.isActive)) {
      throw new UnprocessableEntityException(
        'Admin tidak dapat menonaktifkan atau mengubah perannya sendiri',
      );
    }

    const passwordHash = input.password ? await hashPassword(input.password) : undefined;
    return guardUnique(
      () =>
        this.db.transaction(async (tx) => {
          const activeAdmins = await tx
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.role, 'ADMIN'), eq(users.isActive, true)))
            .orderBy(asc(users.id))
            .for('update');
          const [current] = await tx.select().from(users).where(eq(users.id, id)).for('update');
          if (!current) throw new NotFoundException('User tidak ditemukan');

          if (
            current.role === 'ADMIN' &&
            current.isActive &&
            (input.role !== 'ADMIN' || !input.isActive) &&
            activeAdmins.length <= 1
          ) {
            throw new UnprocessableEntityException('Tidak dapat menonaktifkan Admin aktif terakhir');
          }

          const shouldRevokeSessions =
            passwordHash !== undefined ||
            input.role !== current.role ||
            (current.isActive && !input.isActive);
          const [row] = await tx
            .update(users)
            .set({
              nik: input.nik,
              name: input.name,
              role: input.role,
              building: input.building,
              area: input.area,
              isActive: input.isActive,
              ...(passwordHash ? { passwordHash } : {}),
            })
            .where(eq(users.id, id))
            .returning({
              id: users.id,
              nik: users.nik,
              name: users.name,
              role: users.role,
              building: users.building,
              area: users.area,
              isActive: users.isActive,
            });
          if (shouldRevokeSessions) await tx.delete(sessions).where(eq(sessions.userId, id));
          return row!;
        }),
      'NIK tersebut sudah terdaftar',
    );
  }

  async userRemove(id: string, actorId: string): Promise<{ deactivated: boolean }> {
    if (id === actorId) {
      throw new UnprocessableEntityException('Admin tidak dapat menghapus akunnya sendiri');
    }

    return this.db.transaction(async (tx) => {
      const activeAdmins = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'ADMIN'), eq(users.isActive, true)))
        .orderBy(asc(users.id))
        .for('update');
      const [current] = await tx.select().from(users).where(eq(users.id, id)).for('update');
      if (!current) throw new NotFoundException('User tidak ditemukan');
      if (
        current.role === 'ADMIN' &&
        current.isActive &&
        activeAdmins.length <= 1
      ) {
        throw new UnprocessableEntityException('Tidak dapat menghapus Admin aktif terakhir');
      }

      const [history] = await tx
        .select({ id: dailyChecklists.id })
        .from(dailyChecklists)
        .where(eq(dailyChecklists.userId, id))
        .limit(1);
      await tx.delete(sessions).where(eq(sessions.userId, id));

      if (history) {
        await tx.update(users).set({ isActive: false }).where(eq(users.id, id));
        return { deactivated: true };
      }

      await tx.delete(users).where(eq(users.id, id));
      return { deactivated: false };
    });
  }

  // ---------- PO ----------

  async poList({
    q,
    page,
    limit,
    sortBy,
    sortOrder,
    filterPo,
    filterArticle,
    filterModel,
    filterDestination,
    filterCell,
    filterFactory,
  }: PoListQuery): Promise<PaginatedResult<PoMasterDto>> {
    const where = and(
      q
        ? or(
            ilike(poMasters.poNumber, like(q)),
            ilike(poMasters.article, like(q)),
            ilike(poMasters.model, like(q)),
            ilike(poMasters.destination, like(q)),
            ilike(poMasters.cellCode, like(q)),
            ilike(poMasters.factoryCode, like(q)),
          )
        : undefined,
      filterPo.length > 0 ? inArray(poMasters.poNumber, filterPo) : undefined,
      filterArticle.length > 0 ? inArray(poMasters.article, filterArticle) : undefined,
      filterModel.length > 0 ? inArray(poMasters.model, filterModel) : undefined,
      filterDestination.length > 0 ? inArray(poMasters.destination, filterDestination) : undefined,
      filterCell.length > 0 ? inArray(poMasters.cellCode, filterCell) : undefined,
      filterFactory.length > 0 ? inArray(poMasters.factoryCode, filterFactory) : undefined,
    );
    const sortColumn =
      sortBy === 'article'
        ? poMasters.article
        : sortBy === 'model'
          ? poMasters.model
          : sortBy === 'destination'
            ? poMasters.destination
            : sortBy === 'cellCode'
              ? poMasters.cellCode
              : sortBy === 'factoryCode'
                ? poMasters.factoryCode
                : poMasters.poNumber;
    const [total] = await this.db.select({ value: count() }).from(poMasters).where(where);
    const items = await this.db
      .select()
      .from(poMasters)
      .where(where)
      .orderBy(
        sortOrder === 'desc' ? desc(sortColumn) : asc(sortColumn),
        asc(poMasters.poNumber),
        asc(poMasters.article),
      )
      .limit(limit)
      .offset((page - 1) * limit);
    return new PaginatedResult(items, page, limit, total?.value ?? 0);
  }

  async poFacets({
    q,
    field,
  }: PoFacetQuery): Promise<{ value: string; count: number }[]> {
    const column = {
      poNumber: poMasters.poNumber,
      article: poMasters.article,
      model: poMasters.model,
      destination: poMasters.destination,
      cellCode: poMasters.cellCode,
      factoryCode: poMasters.factoryCode,
    }[field];
    const where = q
      ? or(
          ilike(poMasters.poNumber, like(q)),
          ilike(poMasters.article, like(q)),
          ilike(poMasters.model, like(q)),
          ilike(poMasters.destination, like(q)),
          ilike(poMasters.cellCode, like(q)),
          ilike(poMasters.factoryCode, like(q)),
        )
      : undefined;
    const rows = await this.db
      .select({ value: column, count: count() })
      .from(poMasters)
      .where(where)
      .groupBy(column)
      .orderBy(asc(column))
      .limit(500);
    return rows.map((row) => ({ value: String(row.value), count: row.count }));
  }

  async poCreate(input: PoMasterInput): Promise<PoMasterDto> {
    const [row] = await guardUnique(
      () => this.db.insert(poMasters).values(input).returning(),
      'PO dan Article tersebut sudah ada',
    );
    return row!;
  }

  async poUpdate(id: number, input: PoMasterInput): Promise<PoMasterDto> {
    const [row] = await guardUnique(
      () => this.db.update(poMasters).set(input).where(eq(poMasters.id, id)).returning(),
      'PO dan Article tersebut sudah ada',
    );
    if (!row) throw new NotFoundException('PO tidak ditemukan');
    return row;
  }

  async poRemove(id: number): Promise<void> {
    const removed = await this.db.delete(poMasters).where(eq(poMasters.id, id)).returning();
    if (removed.length === 0) throw new NotFoundException('PO tidak ditemukan');
  }

  async poImport(file: Buffer | undefined, { mode }: ImportQuery): Promise<ImportResultDto> {
    const rows = toUpperMap(
      parseTabular(file, ['PO', 'ARTIKEL', 'MODEL', 'DESTINATION', 'CELL', 'FACTORY']),
    );
    const unique = new Map<string, typeof poMasters.$inferInsert>();
    for (const row of rows) {
      const poNumber = row.PO!.slice(0, 30);
      const article = row.ARTIKEL!.slice(0, 30);
      if (!poNumber || !article) continue;
      unique.set(`${poNumber}|${article}`, {
        poNumber,
        article,
        model: row.MODEL!.slice(0, 100),
        destination: row.DESTINATION!.slice(0, 100),
        factoryCode: row.FACTORY!.slice(0, 10),
        cellCode: row.CELL!.slice(0, 20),
      });
    }
    const values = [...unique.values()];

    return this.db.transaction(async (tx) => {
      if (mode === 'replace') await tx.delete(poMasters);
      const [before] = await tx.select({ value: count() }).from(poMasters);
      for (let i = 0; i < values.length; i += BATCH) {
        await tx
          .insert(poMasters)
          .values(values.slice(i, i + BATCH))
          .onConflictDoUpdate({
            target: [poMasters.poNumber, poMasters.article],
            set: {
              model: sql`excluded.model`,
              destination: sql`excluded.destination`,
              factoryCode: sql`excluded.factory_code`,
              cellCode: sql`excluded.cell_code`,
            },
          });
      }
      const [after] = await tx.select({ value: count() }).from(poMasters);
      const added = (after?.value ?? 0) - (before?.value ?? 0);
      return { added, updated: values.length - added, skipped: rows.length - values.length };
    });
  }

  async poExport(): Promise<Buffer> {
    const rows = await this.db
      .select()
      .from(poMasters)
      .orderBy(asc(poMasters.poNumber), asc(poMasters.article));
    return toCsv(
      ['PO', 'ARTIKEL', 'MODEL', 'DESTINATION', 'CELL', 'FACTORY'],
      rows.map((r) => [r.poNumber, r.article, r.model, r.destination, r.cellCode, r.factoryCode]),
    );
  }

  poTemplate(format: 'csv' | 'xlsx'): Buffer {
    const headers = ['PO', 'ARTIKEL', 'MODEL', 'DESTINATION', 'CELL', 'FACTORY'];
    const sample = [['1234567890', 'ART-001', 'ADIZERO BK', 'USA', 'F2-14', 'F2']];
    return format === 'xlsx' ? toXlsx(headers, sample, 'Master PO') : toCsv(headers, sample);
  }

  // ---------- Defect ----------

  defectOptions(): Promise<DefectOptionDto[]> {
    return this.db
      .select({
        area: defectMasters.area,
        name: defectMasters.name,
        description: defectMasters.description,
      })
      .from(defectMasters)
      .orderBy(asc(defectMasters.area), asc(defectMasters.name));
  }

  async defectList({
    q,
    page,
    limit,
    sortBy,
    sortOrder,
  }: AdminListQuery): Promise<PaginatedResult<DefectMasterDto>> {
    const where = q
      ? or(
          ilike(defectMasters.name, like(q)),
          ilike(defectMasters.area, like(q)),
          ilike(defectMasters.description, like(q)),
        )
      : undefined;
    const sortColumn =
      sortBy === 'name'
        ? defectMasters.name
        : sortBy === 'description'
          ? defectMasters.description
          : defectMasters.area;
    const [total] = await this.db.select({ value: count() }).from(defectMasters).where(where);
    const items = await this.db
      .select()
      .from(defectMasters)
      .where(where)
      .orderBy(
        sortOrder === 'desc' ? desc(sortColumn) : asc(sortColumn),
        asc(defectMasters.area),
        asc(defectMasters.name),
      )
      .limit(limit)
      .offset((page - 1) * limit);
    return new PaginatedResult(items, page, limit, total?.value ?? 0);
  }

  async defectCreate(input: DefectMasterInput): Promise<DefectMasterDto> {
    const [row] = await guardUnique(
      () => this.db.insert(defectMasters).values(input).returning(),
      'Defect tersebut sudah ada di area itu',
    );
    return row!;
  }

  async defectUpdate(id: number, input: DefectMasterInput): Promise<DefectMasterDto> {
    const [row] = await guardUnique(
      () => this.db.update(defectMasters).set(input).where(eq(defectMasters.id, id)).returning(),
      'Defect tersebut sudah ada di area itu',
    );
    if (!row) throw new NotFoundException('Defect tidak ditemukan');
    return row;
  }

  async defectRemove(id: number): Promise<void> {
    const removed = await this.db.delete(defectMasters).where(eq(defectMasters.id, id)).returning();
    if (removed.length === 0) throw new NotFoundException('Defect tidak ditemukan');
  }

  async defectImport(file: Buffer | undefined, { mode }: ImportQuery): Promise<ImportResultDto> {
    const rows = toUpperMap(parseTabular(file, ['AREA', 'DEFECT NAME', 'DESKRIPSI']));
    const unique = new Map<string, typeof defectMasters.$inferInsert>();
    for (const row of rows) {
      const area = row.AREA!.slice(0, 50);
      const name = row['DEFECT NAME']!.slice(0, 100);
      if (!area || !name) continue;
      unique.set(`${area}|${name}`, { area, name, description: row.DESKRIPSI! });
    }
    const values = [...unique.values()];

    return this.db.transaction(async (tx) => {
      if (mode === 'replace') await tx.delete(defectMasters);
      const [before] = await tx.select({ value: count() }).from(defectMasters);
      for (let i = 0; i < values.length; i += BATCH) {
        await tx
          .insert(defectMasters)
          .values(values.slice(i, i + BATCH))
          .onConflictDoUpdate({
            target: [defectMasters.area, defectMasters.name],
            set: { description: sql`excluded.description` },
          });
      }
      const [after] = await tx.select({ value: count() }).from(defectMasters);
      const added = (after?.value ?? 0) - (before?.value ?? 0);
      return { added, updated: values.length - added, skipped: rows.length - values.length };
    });
  }

  async defectExport(): Promise<Buffer> {
    const rows = await this.db
      .select()
      .from(defectMasters)
      .orderBy(asc(defectMasters.area), asc(defectMasters.name));
    return toCsv(
      ['AREA', 'DEFECT NAME', 'DESKRIPSI'],
      rows.map((r) => [r.area, r.name, r.description]),
    );
  }

  defectTemplate(format: 'csv' | 'xlsx'): Buffer {
    const headers = ['AREA', 'DEFECT NAME', 'DESKRIPSI'];
    const sample = [['Cutting', 'Damage Material', 'Material robek atau cacat']];
    return format === 'xlsx' ? toXlsx(headers, sample, 'Master Defect') : toCsv(headers, sample);
  }

  // ---------- Point SOP (activity + jadwal) ----------

  private pointSelect() {
    return this.db
      .select({
        id: activitySchedules.id,
        code: activities.code,
        area: activities.area,
        process: activities.process,
        title: activities.title,
        type: activities.type,
        startTime: activitySchedules.startTime,
        endTime: activitySchedules.endTime,
        number: activitySchedules.number,
        isActive: activitySchedules.isActive,
      })
      .from(activitySchedules)
      .innerJoin(activities, eq(activities.id, activitySchedules.activityId));
  }

  pointList(): Promise<PointMasterDto[]> {
    return this.pointSelect().orderBy(
      sql`${activitySchedules.isActive} desc`,
      asc(activitySchedules.startTime),
      asc(activitySchedules.number),
    );
  }

  async pointCreate(input: PointInput): Promise<PointMasterDto> {
    const id = await this.db.transaction(async (tx) => {
      const [activity] = await tx
        .insert(activities)
        .values({
          code: `ADM-${randomBytes(4).toString('hex').toUpperCase()}`,
          area: input.area,
          process: input.process,
          title: input.title,
          type: input.type,
        })
        .returning({ id: activities.id });
      const [schedule] = await tx
        .insert(activitySchedules)
        .values({
          activityId: activity!.id,
          startTime: input.startTime,
          endTime: input.endTime,
          number: input.number,
          isActive: input.isActive,
        })
        .returning({ id: activitySchedules.id });
      return schedule!.id;
    });
    await this.syncDrafts();
    return this.pointOne(id);
  }

  private async pointOne(id: string): Promise<PointMasterDto> {
    const [row] = await this.pointSelect().where(eq(activitySchedules.id, id));
    if (!row) throw new NotFoundException('Point tidak ditemukan');
    return row;
  }

  async pointUpdate(id: string, input: PointInput): Promise<PointMasterDto> {
    const current = await this.pointOne(id);
    await guardUnique(
      () =>
        this.db.transaction(async (tx) => {
          await tx
            .update(activities)
            .set({
              area: input.area,
              process: input.process,
              title: input.title,
              type: input.type,
            })
            .where(eq(activities.code, current.code));
          await tx
            .update(activitySchedules)
            .set({
              startTime: input.startTime,
              endTime: input.endTime,
              number: input.number,
              isActive: input.isActive,
            })
            .where(eq(activitySchedules.id, id));
        }),
      'Point tersebut sudah ada pada jam itu',
    );
    await this.syncDrafts();
    return this.pointOne(id);
  }

  /** Point yang sudah dipakai checklist hanya dinonaktifkan agar riwayat tetap utuh. */
  async pointRemove(id: string): Promise<{ deactivated: boolean }> {
    const current = await this.pointOne(id);
    // Nonaktifkan dulu agar item kosong di checklist draft ikut terbuang.
    await this.db
      .update(activitySchedules)
      .set({ isActive: false })
      .where(eq(activitySchedules.id, id));
    await this.syncDrafts();
    const [used] = await this.db
      .select({ value: count() })
      .from(checklistItems)
      .where(eq(checklistItems.activityScheduleId, id));

    if (used?.value) {
      return { deactivated: true };
    }

    await this.db.transaction(async (tx) => {
      await tx.delete(activitySchedules).where(eq(activitySchedules.id, id));
      const [activity] = await tx
        .select({ id: activities.id })
        .from(activities)
        .where(eq(activities.code, current.code));
      if (!activity) return;
      const [others] = await tx
        .select({ value: count() })
        .from(activitySchedules)
        .where(and(eq(activitySchedules.activityId, activity.id)));
      if (!others?.value) await tx.delete(activities).where(eq(activities.id, activity.id));
    });
    return { deactivated: false };
  }

  async pointExport(): Promise<Buffer> {
    const rows = await this.pointList();
    return toCsv(
      ['JAM MULAI', 'JAM SELESAI', 'NO', 'AREA', 'PROSES', 'POINT SOP', 'TIPE', 'AKTIF', 'KODE'],
      rows.map((r) => [
        r.startTime,
        r.endTime,
        r.number,
        r.area,
        r.process,
        r.title,
        r.type === 'VALIDATION' ? 'Validasi' : 'Standar',
        r.isActive ? 'Ya' : 'Tidak',
        r.code,
      ]),
    );
  }
}
