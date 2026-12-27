import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import type { ReadStream } from 'node:fs';
import {
  MAX_PHOTOS_PER_ITEM,
  type MdCalibrationAdminDto,
  type MdCalibrationAdminOptionsDto,
  type MdCalibrationAdminSlotDto,
  type MdCalibrationHistoryDto,
  type MdCalibrationMachineDto,
  type MdCalibrationPointSummaryDto,
  type MdCalibrationSessionDto,
  type MdMachineDto,
  type MdMachineLookupDto,
} from '@rqc/shared';
import type {
  AdminListQuery,
  MdCalibrationAdminCreateInput,
  MdCalibrationAdminFacetQuery,
  MdCalibrationAdminQuery,
  MdCalibrationAdminUpdateInput,
  MdCalibrationHistoryQuery,
  MdCalibrationSlotDraftInput,
  MdCalibrationSlotInput,
  MdMachineInput,
} from '@rqc/validation';

import type { Env } from '../../config/env.validation.js';
import { DRIZZLE, type Database, type DbExecutor } from '../../database/database.provider.js';
import { PaginatedResult } from '../../common/paginated-result.js';
import {
  mdAreas,
  mdBuildings,
  mdCalibrationSessions,
  mdCalibrationSlotPhotos,
  mdCalibrationSlots,
  mdCells,
  mdMachines,
  users,
} from '../../database/schema/index.js';
import { decodeCsv, readCsv } from '../../database/seed/csv-reader.js';
import { readFirstSheet } from '../../database/seed/xlsx-reader.js';
import { toCsv } from '../admin/csv.js';
import { toXlsx } from '../admin/xlsx.js';
import { FileStorageService } from '../file-storage/file-storage.service.js';

const CALIBRATION_HOURS = Array.from({ length: 10 }, (_, index) => {
  const start = 7 + index;
  return {
    number: index + 1,
    startTime: `${String(start).padStart(2, '0')}:00`,
    endTime: `${String(start + 1).padStart(2, '0')}:00`,
  };
});

type MachineNameTable = typeof mdBuildings | typeof mdCells | typeof mdAreas;

async function resolveMachineName(
  executor: DbExecutor,
  table: MachineNameTable,
  value: string,
): Promise<string | null> {
  const name = value.trim();
  if (!name) return null;

  const [created] = await executor
    .insert(table)
    .values({ name })
    .onConflictDoNothing()
    .returning({ id: table.id });
  if (created) return created.id;

  const [existing] = await executor
    .select({ id: table.id })
    .from(table)
    .where(eq(table.name, name))
    .limit(1);
  if (!existing) throw new ConflictException(`Data "${name}" tidak dapat disimpan`);
  return existing.id;
}

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string; cause?: { code?: string } })?.code;
  const causeCode = (error as { cause?: { code?: string } })?.cause?.code;
  return code === '23505' || causeCode === '23505';
}

function slotHasAnyAnswer(slot: {
  acrylic: string | null;
  ferrous: string | null;
  ferrousAcrylic: string | null;
  nonFerrous: string | null;
  conditionalMachine: string | null;
}): boolean {
  return (
    slot.acrylic !== null ||
    slot.ferrous !== null ||
    slot.ferrousAcrylic !== null ||
    slot.nonFerrous !== null ||
    slot.conditionalMachine !== null
  );
}

function slotIsComplete(slot: {
  acrylic: string | null;
  ferrous: string | null;
  ferrousAcrylic: string | null;
  nonFerrous: string | null;
  conditionalMachine: string | null;
  remarks: string;
}): boolean {
  return (
    slot.acrylic !== null &&
    slot.ferrous !== null &&
    slot.ferrousAcrylic !== null &&
    slot.nonFerrous !== null &&
    slot.conditionalMachine !== null &&
    (slot.conditionalMachine !== 'NOT_OK' || slot.remarks.trim().length > 0)
  );
}

interface MachineRow {
  serialNumber: string;
  qrCode: string;
  barcode: string;
  barcodeViewReport: string | null;
  typeMesin: string | null;
  areaCalibration: string | null;
  fileCertification: string | null;
  image: string | null;
  factory: string | null;
  cell: string | null;
  building: string | null;
  row: number;
}

function normalizedName(value: string): string {
  return value.trim().toLocaleLowerCase('en');
}

function serialNumberText(value: string): string {
  if (!/[eE]/.test(value)) return value;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? String(parsed) : value;
}

function excelCellText(value: string): string {
  if (!value.trim()) return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return value;
  if (Number.isInteger(number) && number >= 36526 && number <= 80000) {
    return new Date(Date.UTC(1899, 11, 30) + number * 86_400_000).toISOString().slice(0, 10);
  }
  return /^\d+\.0+$/.test(value) && Number.isInteger(number) ? String(number) : value;
}

@Injectable()
export class MdCalibrationService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly storage: FileStorageService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private todayDate(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: this.config.get('APP_TIMEZONE', { infer: true }),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  async lookupMachine(userId: string, code: string): Promise<MdMachineLookupDto> {
    const normalizedCode = code.trim();
    const [machine] = await this.db
      .select({
        id: mdMachines.id,
        serialNumber: mdMachines.serialNumber,
        qrCode: mdMachines.qrCode,
        typeMesin: mdMachines.typeMesin,
        areaCalibration: sql<string | null>`coalesce(${mdMachines.areaCalibration}, ${mdAreas.name})`,
        fileCertification: mdMachines.fileCertification,
        image: mdMachines.image,
        barcode: mdMachines.barcode,
        barcodeViewReport: mdMachines.barcodeViewReport,
        factory: mdBuildings.name,
        cell: mdCells.name,
        building: mdMachines.building,
      })
      .from(mdMachines)
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .leftJoin(mdAreas, eq(mdAreas.id, mdMachines.areaId))
      .where(
        or(
          eq(mdMachines.qrCode, normalizedCode),
          eq(mdMachines.serialNumber, normalizedCode),
          eq(mdMachines.barcode, normalizedCode),
        ),
      )
      .limit(1);

    if (!machine) throw new NotFoundException('Mesin dengan QR/serial number tersebut tidak ditemukan');

    const [session] = await this.db
      .select({ id: mdCalibrationSessions.id })
      .from(mdCalibrationSessions)
      .where(
        and(
          eq(mdCalibrationSessions.machineId, machine.id),
          eq(mdCalibrationSessions.userId, userId),
          eq(mdCalibrationSessions.calibrationDate, this.todayDate()),
        ),
      )
      .limit(1);

    return {
      machine,
      session: session ? await this.getSession(userId, session.id) : null,
    };
  }

  async listTodayMachines(userId: string): Promise<MdCalibrationMachineDto[]> {
    const rows = await this.db
      .select({
        sessionId: mdCalibrationSessions.id,
        id: mdMachines.id,
        serialNumber: mdMachines.serialNumber,
        qrCode: mdMachines.qrCode,
        typeMesin: mdMachines.typeMesin,
        areaCalibration: sql<string | null>`coalesce(${mdMachines.areaCalibration}, ${mdAreas.name})`,
        fileCertification: mdMachines.fileCertification,
        image: mdMachines.image,
        barcode: mdMachines.barcode,
        barcodeViewReport: mdMachines.barcodeViewReport,
        factory: mdBuildings.name,
        cell: mdCells.name,
        building: mdMachines.building,
      })
      .from(mdCalibrationSessions)
      .innerJoin(mdMachines, eq(mdMachines.id, mdCalibrationSessions.machineId))
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .leftJoin(mdAreas, eq(mdAreas.id, mdMachines.areaId))
      .where(
        and(
          eq(mdCalibrationSessions.userId, userId),
          eq(mdCalibrationSessions.calibrationDate, this.todayDate()),
        ),
      )
      .orderBy(asc(mdCalibrationSessions.createdAt));

    return Promise.all(
      rows.map(async ({ sessionId, ...machine }) => ({
        machine,
        session: await this.getSession(userId, sessionId),
      })),
    );
  }

  async listHistory(
    userId: string,
    query: MdCalibrationHistoryQuery,
  ): Promise<PaginatedResult<MdCalibrationHistoryDto>> {
    const anyPointSql = sql`(
      ${mdCalibrationSlots.submittedAt} is not null
      or ${mdCalibrationSlots.acrylic} is not null
      or ${mdCalibrationSlots.ferrous} is not null
      or ${mdCalibrationSlots.ferrousAcrylic} is not null
      or ${mdCalibrationSlots.nonFerrous} is not null
      or ${mdCalibrationSlots.conditionalMachine} is not null
    )`;
    const statusFilter =
      query.status === 'SUBMITTED'
        ? sql`exists (
            select 1 from ${mdCalibrationSlots}
            where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
          ) and not exists (
            select 1 from ${mdCalibrationSlots}
            where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
              and ${mdCalibrationSlots.submittedAt} is null
          )`
        : query.status === 'NOT_STARTED'
          ? sql`not exists (
              select 1 from ${mdCalibrationSlots}
              where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
                and ${anyPointSql}
            )`
          : query.status === 'IN_PROGRESS'
            ? sql`exists (
                select 1 from ${mdCalibrationSlots}
                where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
                  and ${anyPointSql}
              ) and exists (
                select 1 from ${mdCalibrationSlots}
                where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
                  and ${mdCalibrationSlots.submittedAt} is null
              )`
            : undefined;

    const where = and(
      eq(mdCalibrationSessions.userId, userId),
      query.from ? gte(mdCalibrationSessions.calibrationDate, query.from) : undefined,
      query.to ? lte(mdCalibrationSessions.calibrationDate, query.to) : undefined,
      statusFilter,
    );

    const [total] = await this.db
      .select({ value: count() })
      .from(mdCalibrationSessions)
      .where(where);

    const rows = await this.db
      .select({
        sessionId: mdCalibrationSessions.id,
        date: mdCalibrationSessions.calibrationDate,
        scannedAt: mdCalibrationSessions.createdAt,
        id: mdMachines.id,
        serialNumber: mdMachines.serialNumber,
        qrCode: mdMachines.qrCode,
        typeMesin: mdMachines.typeMesin,
        areaCalibration: sql<string | null>`coalesce(${mdMachines.areaCalibration}, ${mdAreas.name})`,
        fileCertification: mdMachines.fileCertification,
        image: mdMachines.image,
        barcode: mdMachines.barcode,
        barcodeViewReport: mdMachines.barcodeViewReport,
        factory: mdBuildings.name,
        cell: mdCells.name,
        building: mdMachines.building,
      })
      .from(mdCalibrationSessions)
      .innerJoin(mdMachines, eq(mdMachines.id, mdCalibrationSessions.machineId))
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .leftJoin(mdAreas, eq(mdAreas.id, mdMachines.areaId))
      .where(where)
      .orderBy(desc(mdCalibrationSessions.calibrationDate), desc(mdCalibrationSessions.createdAt))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    const items = await Promise.all(
      rows.map(async ({ sessionId, date, scannedAt, ...machine }): Promise<MdCalibrationHistoryDto> => {
        const session = await this.getSession(userId, sessionId);
        const totalPoints = session.slots.length * 5;
        let completedPoints = 0;
        let notOkPoints = 0;
        for (const slot of session.slots) {
          const results = [
            slot.acrylic,
            slot.ferrous,
            slot.ferrousAcrylic,
            slot.nonFerrous,
            slot.conditionalMachine,
          ];
          completedPoints += results.filter((value) => value !== null).length;
          notOkPoints += results.filter((value) => value === 'FAIL' || value === 'NOT_OK').length;
        }
        const status =
          session.slots.length > 0 && session.slots.every((slot) => slot.status === 'SUBMITTED')
            ? 'SUBMITTED'
            : completedPoints > 0
              ? 'IN_PROGRESS'
              : 'NOT_STARTED';

        return {
          id: sessionId,
          date,
          scannedAt: scannedAt.toISOString(),
          machine,
          session,
          status,
          totalPoints,
          completedPoints,
          notOkPoints,
        };
      }),
    );

    return new PaginatedResult(items, query.page, query.limit, total?.value ?? 0);
  }

  async createSession(userId: string, machineId: string): Promise<MdCalibrationSessionDto> {
    await this.db.transaction(async (tx) => {
      const [machine] = await tx
        .select({ id: mdMachines.id })
        .from(mdMachines)
        .where(eq(mdMachines.id, machineId))
        .limit(1);
      if (!machine) throw new NotFoundException('Mesin tidak ditemukan');

      const [session] = await tx
        .insert(mdCalibrationSessions)
        .values({
          machineId,
          userId,
          calibrationDate: this.todayDate(),
        })
        .onConflictDoNothing({
          target: [
            mdCalibrationSessions.machineId,
            mdCalibrationSessions.userId,
            mdCalibrationSessions.calibrationDate,
          ],
        })
        .returning({ id: mdCalibrationSessions.id });

      const [existing] = session
        ? [session]
        : await tx
            .select({ id: mdCalibrationSessions.id })
            .from(mdCalibrationSessions)
            .where(
              and(
                eq(mdCalibrationSessions.machineId, machineId),
                eq(mdCalibrationSessions.userId, userId),
                eq(mdCalibrationSessions.calibrationDate, this.todayDate()),
              ),
            )
            .limit(1);
      if (!existing) throw new ConflictException('Sesi kalibrasi gagal dibuat');

      await tx
        .insert(mdCalibrationSlots)
        .values(CALIBRATION_HOURS.map((slot) => ({ sessionId: existing.id, ...slot })))
        .onConflictDoNothing();
    });

    const [session] = await this.db
      .select({ id: mdCalibrationSessions.id })
      .from(mdCalibrationSessions)
      .where(
        and(
          eq(mdCalibrationSessions.machineId, machineId),
          eq(mdCalibrationSessions.userId, userId),
          eq(mdCalibrationSessions.calibrationDate, this.todayDate()),
        ),
      )
      .limit(1);
    if (!session) throw new NotFoundException('Sesi kalibrasi tidak ditemukan');
    return this.getSession(userId, session.id);
  }

  async getSession(userId: string, sessionId: string): Promise<MdCalibrationSessionDto> {
    const [session] = await this.db
      .select({
        id: mdCalibrationSessions.id,
        date: mdCalibrationSessions.calibrationDate,
      })
      .from(mdCalibrationSessions)
      .where(
        and(eq(mdCalibrationSessions.id, sessionId), eq(mdCalibrationSessions.userId, userId)),
      )
      .limit(1);
    if (!session) throw new NotFoundException('Sesi kalibrasi tidak ditemukan');

    let slots = await this.db
      .select()
      .from(mdCalibrationSlots)
      .where(eq(mdCalibrationSlots.sessionId, sessionId))
      .orderBy(asc(mdCalibrationSlots.number));
    if (slots.length === 0) {
      await this.db
        .insert(mdCalibrationSlots)
        .values(CALIBRATION_HOURS.map((slot) => ({ sessionId, ...slot })))
        .onConflictDoNothing();
      slots = await this.db
        .select()
        .from(mdCalibrationSlots)
        .where(eq(mdCalibrationSlots.sessionId, sessionId))
        .orderBy(asc(mdCalibrationSlots.number));
    }
    const photos =
      slots.length > 0
        ? await this.db
            .select({ id: mdCalibrationSlotPhotos.id, slotId: mdCalibrationSlotPhotos.slotId })
            .from(mdCalibrationSlotPhotos)
            .where(inArray(mdCalibrationSlotPhotos.slotId, slots.map((slot) => slot.id)))
        : [];
    const photosBySlot = new Map<string, { id: string }[]>();
    for (const photo of photos) {
      const current = photosBySlot.get(photo.slotId) ?? [];
      current.push({ id: photo.id });
      photosBySlot.set(photo.slotId, current);
    }

    return {
      ...session,
      slots: slots.map((slot) => ({
        id: slot.id,
        number: slot.number,
        startTime: slot.startTime,
        endTime: slot.endTime,
        status:
          slot.submittedAt || slotIsComplete(slot)
            ? 'SUBMITTED'
            : slotHasAnyAnswer(slot)
              ? 'IN_PROGRESS'
              : 'NOT_STARTED',
        acrylic: slot.acrylic as MdCalibrationSessionDto['slots'][number]['acrylic'],
        ferrous: slot.ferrous as MdCalibrationSessionDto['slots'][number]['ferrous'],
        ferrousAcrylic: slot.ferrousAcrylic as MdCalibrationSessionDto['slots'][number]['ferrousAcrylic'],
        nonFerrous: slot.nonFerrous as MdCalibrationSessionDto['slots'][number]['nonFerrous'],
        conditionalMachine: slot.conditionalMachine as MdCalibrationSessionDto['slots'][number]['conditionalMachine'],
        remarks: slot.remarks,
        photos: photosBySlot.get(slot.id) ?? [],
      })),
    };
  }

  async startSlot(userId: string, slotId: string): Promise<MdCalibrationSessionDto> {
    const [slot] = await this.db
      .select({
        id: mdCalibrationSlots.id,
        startedAt: mdCalibrationSlots.startedAt,
        submittedAt: mdCalibrationSlots.submittedAt,
        sessionId: mdCalibrationSessions.id,
      })
      .from(mdCalibrationSlots)
      .innerJoin(mdCalibrationSessions, eq(mdCalibrationSessions.id, mdCalibrationSlots.sessionId))
      .where(and(eq(mdCalibrationSlots.id, slotId), eq(mdCalibrationSessions.userId, userId)))
      .limit(1);
    if (!slot) throw new NotFoundException('Slot kalibrasi tidak ditemukan');
    if (slot.submittedAt) throw new ConflictException('Slot kalibrasi sudah dikirim');
    if (!slot.startedAt) {
      await this.db
        .update(mdCalibrationSlots)
        .set({ startedAt: new Date() })
        .where(eq(mdCalibrationSlots.id, slotId));
    }
    return this.getSession(userId, slot.sessionId);
  }

  async saveSlotDraft(
    userId: string,
    slotId: string,
    input: MdCalibrationSlotDraftInput,
  ): Promise<MdCalibrationSessionDto> {
    const [slot] = await this.db
      .select({
        id: mdCalibrationSlots.id,
        startedAt: mdCalibrationSlots.startedAt,
        submittedAt: mdCalibrationSlots.submittedAt,
        acrylic: mdCalibrationSlots.acrylic,
        ferrous: mdCalibrationSlots.ferrous,
        ferrousAcrylic: mdCalibrationSlots.ferrousAcrylic,
        nonFerrous: mdCalibrationSlots.nonFerrous,
        conditionalMachine: mdCalibrationSlots.conditionalMachine,
        remarks: mdCalibrationSlots.remarks,
        sessionId: mdCalibrationSessions.id,
      })
      .from(mdCalibrationSlots)
      .innerJoin(mdCalibrationSessions, eq(mdCalibrationSessions.id, mdCalibrationSlots.sessionId))
      .where(and(eq(mdCalibrationSlots.id, slotId), eq(mdCalibrationSessions.userId, userId)))
      .limit(1);
    if (!slot) throw new NotFoundException('Slot kalibrasi tidak ditemukan');

    const next = {
      acrylic: input.acrylic !== undefined ? input.acrylic : slot.acrylic,
      ferrous: input.ferrous !== undefined ? input.ferrous : slot.ferrous,
      ferrousAcrylic:
        input.ferrousAcrylic !== undefined ? input.ferrousAcrylic : slot.ferrousAcrylic,
      nonFerrous: input.nonFerrous !== undefined ? input.nonFerrous : slot.nonFerrous,
      conditionalMachine:
        input.conditionalMachine !== undefined
          ? input.conditionalMachine
          : slot.conditionalMachine,
      remarks:
        input.remarks !== undefined
          ? input.remarks
          : input.conditionalMachine === 'OK'
            ? ''
            : slot.remarks,
    };

    const now = new Date();
    const hasAny = slotHasAnyAnswer(next);
    const complete = slotIsComplete(next);

    await this.db
      .update(mdCalibrationSlots)
      .set({
        ...next,
        startedAt: hasAny ? (slot.startedAt ?? now) : null,
        submittedAt: complete ? (slot.submittedAt ?? now) : null,
      })
      .where(eq(mdCalibrationSlots.id, slotId));
    return this.getSession(userId, slot.sessionId);
  }

  async submitSlot(
    userId: string,
    slotId: string,
    input: MdCalibrationSlotInput,
  ): Promise<MdCalibrationSessionDto> {
    const [slot] = await this.db
      .select({
        id: mdCalibrationSlots.id,
        startedAt: mdCalibrationSlots.startedAt,
        submittedAt: mdCalibrationSlots.submittedAt,
        sessionId: mdCalibrationSessions.id,
      })
      .from(mdCalibrationSlots)
      .innerJoin(mdCalibrationSessions, eq(mdCalibrationSessions.id, mdCalibrationSlots.sessionId))
      .where(and(eq(mdCalibrationSlots.id, slotId), eq(mdCalibrationSessions.userId, userId)))
      .limit(1);
    if (!slot) throw new NotFoundException('Slot kalibrasi tidak ditemukan');
    if (!slot.startedAt) throw new ConflictException('Mulai slot sebelum mengisi checklist');
    if (slot.submittedAt) throw new ConflictException('Slot kalibrasi sudah dikirim');

    await this.db
      .update(mdCalibrationSlots)
      .set({ ...input, submittedAt: new Date() })
      .where(eq(mdCalibrationSlots.id, slotId));
    return this.getSession(userId, slot.sessionId);
  }

  async addSlotPhoto(userId: string, slotId: string, image: Buffer): Promise<MdCalibrationSessionDto> {
    const [slot] = await this.db
      .select({
        id: mdCalibrationSlots.id,
        startedAt: mdCalibrationSlots.startedAt,
        conditionalMachine: mdCalibrationSlots.conditionalMachine,
        sessionId: mdCalibrationSessions.id,
      })
      .from(mdCalibrationSlots)
      .innerJoin(mdCalibrationSessions, eq(mdCalibrationSessions.id, mdCalibrationSlots.sessionId))
      .where(and(eq(mdCalibrationSlots.id, slotId), eq(mdCalibrationSessions.userId, userId)))
      .limit(1);
    if (!slot) throw new NotFoundException('Slot kalibrasi tidak ditemukan');
    if (slot.conditionalMachine !== 'NOT_OK' && !slot.startedAt) {
      throw new ConflictException('Pilih Conditional Machine NOT OK sebelum menambah foto');
    }
    if (!slot.startedAt) {
      await this.db
        .update(mdCalibrationSlots)
        .set({ startedAt: new Date() })
        .where(eq(mdCalibrationSlots.id, slotId));
    }
    const existingPhotos = await this.db
      .select({ id: mdCalibrationSlotPhotos.id })
      .from(mdCalibrationSlotPhotos)
      .where(eq(mdCalibrationSlotPhotos.slotId, slotId));
    if (existingPhotos.length >= MAX_PHOTOS_PER_ITEM) {
      throw new UnprocessableEntityException(`Maksimal ${MAX_PHOTOS_PER_ITEM} foto`);
    }

    const stored = await this.storage.saveImage(image);
    try {
      await this.db.insert(mdCalibrationSlotPhotos).values({
        slotId,
        storageKey: stored.key,
        mimeType: stored.mimeType,
        sizeBytes: stored.size,
      });
    } catch (error) {
      await this.storage.remove([stored.key]);
      throw error;
    }
    return this.getSession(userId, slot.sessionId);
  }

  async openPhoto(userId: string, photoId: string): Promise<{ stream: ReadStream; mimeType: string }> {
    const [photo] = await this.db
      .select({
        storageKey: mdCalibrationSlotPhotos.storageKey,
        mimeType: mdCalibrationSlotPhotos.mimeType,
      })
      .from(mdCalibrationSlotPhotos)
      .innerJoin(mdCalibrationSlots, eq(mdCalibrationSlots.id, mdCalibrationSlotPhotos.slotId))
      .innerJoin(mdCalibrationSessions, eq(mdCalibrationSessions.id, mdCalibrationSlots.sessionId))
      .where(
        and(
          eq(mdCalibrationSlotPhotos.id, photoId),
          eq(mdCalibrationSessions.userId, userId),
        ),
      )
      .limit(1);
    if (!photo) throw new NotFoundException('Foto kalibrasi tidak ditemukan');
    return { stream: await this.storage.open(photo.storageKey), mimeType: photo.mimeType };
  }

  async openAdminPhoto(photoId: string): Promise<{ stream: ReadStream; mimeType: string }> {
    const [photo] = await this.db
      .select({
        storageKey: mdCalibrationSlotPhotos.storageKey,
        mimeType: mdCalibrationSlotPhotos.mimeType,
      })
      .from(mdCalibrationSlotPhotos)
      .where(eq(mdCalibrationSlotPhotos.id, photoId))
      .limit(1);
    if (!photo) throw new NotFoundException('Foto kalibrasi tidak ditemukan');
    return { stream: await this.storage.open(photo.storageKey), mimeType: photo.mimeType };
  }

  async listMachines(query: AdminListQuery): Promise<PaginatedResult<MdMachineDto>> {
    const pattern = query.q
      ? `%${query.q.replace(/[\\%_]/g, '\\$&')}%`
      : '';
    const where = pattern
      ? or(
          ilike(mdMachines.serialNumber, pattern),
          ilike(mdMachines.qrCode, pattern),
          ilike(mdMachines.typeMesin, pattern),
          ilike(mdMachines.areaCalibration, pattern),
          ilike(mdMachines.fileCertification, pattern),
          ilike(mdMachines.image, pattern),
          ilike(mdMachines.barcode, pattern),
          ilike(mdMachines.barcodeViewReport, pattern),
          ilike(mdAreas.name, pattern),
          ilike(mdBuildings.name, pattern),
          ilike(mdCells.name, pattern),
          ilike(mdMachines.building, pattern),
        )
      : undefined;
    const [total] = await this.db
      .select({ value: count() })
      .from(mdMachines)
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .leftJoin(mdAreas, eq(mdAreas.id, mdMachines.areaId))
      .where(where);
    const items = await this.db
      .select({
        id: mdMachines.id,
        serialNumber: mdMachines.serialNumber,
        qrCode: mdMachines.qrCode,
        typeMesin: mdMachines.typeMesin,
        areaCalibration: sql<string | null>`coalesce(${mdMachines.areaCalibration}, ${mdAreas.name})`,
        fileCertification: mdMachines.fileCertification,
        image: mdMachines.image,
        barcode: mdMachines.barcode,
        barcodeViewReport: mdMachines.barcodeViewReport,
        factory: mdBuildings.name,
        cell: mdCells.name,
        building: mdMachines.building,
      })
      .from(mdMachines)
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .leftJoin(mdAreas, eq(mdAreas.id, mdMachines.areaId))
      .where(where)
      .orderBy(asc(mdMachines.serialNumber))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    return new PaginatedResult(items, query.page, query.limit, total?.value ?? 0);
  }

  private statusSql(status: string) {
    const anyPointSql = sql`(
      ${mdCalibrationSlots.submittedAt} is not null
      or ${mdCalibrationSlots.acrylic} is not null
      or ${mdCalibrationSlots.ferrous} is not null
      or ${mdCalibrationSlots.ferrousAcrylic} is not null
      or ${mdCalibrationSlots.nonFerrous} is not null
      or ${mdCalibrationSlots.conditionalMachine} is not null
    )`;
    if (status === 'SUBMITTED') {
      return sql`exists (
        select 1 from ${mdCalibrationSlots}
        where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
      ) and not exists (
        select 1 from ${mdCalibrationSlots}
        where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
          and ${mdCalibrationSlots.submittedAt} is null
      )`;
    }
    if (status === 'NOT_STARTED') {
      return sql`not exists (
        select 1 from ${mdCalibrationSlots}
        where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
          and ${anyPointSql}
      )`;
    }
    if (status === 'IN_PROGRESS') {
      return sql`exists (
        select 1 from ${mdCalibrationSlots}
        where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
          and ${anyPointSql}
      ) and exists (
        select 1 from ${mdCalibrationSlots}
        where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
          and ${mdCalibrationSlots.submittedAt} is null
      )`;
    }
    return undefined;
  }

  private buildSessionReportFilters(
    query: MdCalibrationAdminFacetQuery &
      Partial<
        Pick<
          MdCalibrationAdminQuery,
          'filterDate' | 'filterSerial' | 'filterFactory' | 'filterRqc' | 'filterStatus'
        >
      >,
  ) {
    const pattern = query.q ? `%${query.q.replace(/[\\%_]/g, '\\$&')}%` : '';
    const statusFilter = query.status ? this.statusSql(query.status) : undefined;
    const factoryExpr = sql<string>`coalesce(${mdBuildings.name}, ${mdMachines.building}, '')`;
    const filterStatusList = (query.filterStatus ?? [])
      .map((s) => this.statusSql(s))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    return [
      query.from ? gte(mdCalibrationSessions.calibrationDate, query.from) : undefined,
      query.to ? lte(mdCalibrationSessions.calibrationDate, query.to) : undefined,
      statusFilter,
      query.filterDate && query.filterDate.length > 0
        ? inArray(mdCalibrationSessions.calibrationDate, query.filterDate)
        : undefined,
      query.filterSerial && query.filterSerial.length > 0
        ? inArray(mdMachines.serialNumber, query.filterSerial)
        : undefined,
      query.filterFactory && query.filterFactory.length > 0
        ? inArray(factoryExpr, query.filterFactory)
        : undefined,
      query.filterRqc && query.filterRqc.length > 0
        ? inArray(users.name, query.filterRqc)
        : undefined,
      filterStatusList.length > 0 ? or(...filterStatusList) : undefined,
      pattern
        ? or(
            ilike(mdMachines.serialNumber, pattern),
            ilike(mdMachines.typeMesin, pattern),
            ilike(mdBuildings.name, pattern),
            ilike(mdCells.name, pattern),
            ilike(mdMachines.building, pattern),
            ilike(users.nik, pattern),
            ilike(users.name, pattern),
            sql`exists (
              select 1 from ${mdCalibrationSlots}
              where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
                and ${mdCalibrationSlots.remarks} ilike ${pattern}
            )`,
          )
        : undefined,
    ];
  }

  private sessionReportOrder(sortBy: MdCalibrationAdminQuery['sortBy'], sortOrder: 'asc' | 'desc') {
    const dir = sortOrder === 'desc' ? desc : asc;
    const factoryExpr = sql<string>`coalesce(${mdBuildings.name}, ${mdMachines.building}, '')`;
    if (sortBy === 'date') return [dir(mdCalibrationSessions.calibrationDate), desc(mdCalibrationSessions.createdAt)];
    if (sortBy === 'serialNumber') return [dir(mdMachines.serialNumber)];
    if (sortBy === 'factory') return [dir(factoryExpr), dir(mdCells.name)];
    if (sortBy === 'rqc') return [dir(users.name)];
    if (sortBy === 'status') {
      const completedCount = sql<number>`(
        select count(*) from ${mdCalibrationSlots}
        where ${mdCalibrationSlots.sessionId} = ${mdCalibrationSessions.id}
          and ${mdCalibrationSlots.submittedAt} is not null
      )`;
      return [dir(completedCount), desc(mdCalibrationSessions.calibrationDate)];
    }
    return [
      desc(mdCalibrationSessions.calibrationDate),
      desc(mdCalibrationSessions.createdAt),
      asc(mdMachines.serialNumber),
    ];
  }

  private summarizePoint(
    slots: MdCalibrationAdminSlotDto[],
    key: 'acrylic' | 'ferrous' | 'ferrousAcrylic' | 'nonFerrous' | 'conditionalMachine',
  ): MdCalibrationPointSummaryDto {
    let pass = 0;
    let fail = 0;
    for (const slot of slots) {
      const value = slot[key];
      if (value === 'PASS' || value === 'OK') pass += 1;
      else if (value === 'FAIL' || value === 'NOT_OK') fail += 1;
    }
    return { pass, fail, filled: pass + fail };
  }

  private async mapAdminSessions(
    sessionRows: {
      id: string;
      date: string;
      scannedAt: Date;
      serialNumber: string;
      qrCode: string;
      typeMesin: string | null;
      areaCalibration: string | null;
      factory: string | null;
      cell: string | null;
      building: string | null;
      rqcNik: string;
      rqcName: string;
    }[],
  ): Promise<MdCalibrationAdminDto[]> {
    const sessionIds = sessionRows.map((row) => row.id);
    if (sessionIds.length === 0) return [];

    const slotRows = await this.db
      .select()
      .from(mdCalibrationSlots)
      .where(inArray(mdCalibrationSlots.sessionId, sessionIds))
      .orderBy(asc(mdCalibrationSlots.number));

    const slotIds = slotRows.map((slot) => slot.id);
    const photoRows =
      slotIds.length > 0
        ? await this.db
            .select({
              id: mdCalibrationSlotPhotos.id,
              slotId: mdCalibrationSlotPhotos.slotId,
            })
            .from(mdCalibrationSlotPhotos)
            .where(inArray(mdCalibrationSlotPhotos.slotId, slotIds))
        : [];
    const photosBySlot = new Map<string, string[]>();
    for (const photo of photoRows) {
      const current = photosBySlot.get(photo.slotId) ?? [];
      current.push(photo.id);
      photosBySlot.set(photo.slotId, current);
    }

    const slotsBySession = new Map<string, MdCalibrationAdminSlotDto[]>();
    for (const slot of slotRows) {
      const status: MdCalibrationAdminSlotDto['status'] =
        slot.submittedAt || slotIsComplete(slot)
          ? 'SUBMITTED'
          : slotHasAnyAnswer(slot)
            ? 'IN_PROGRESS'
            : 'NOT_STARTED';
      const mapped: MdCalibrationAdminSlotDto = {
        id: slot.id,
        number: slot.number,
        startTime: slot.startTime,
        endTime: slot.endTime,
        status,
        acrylic: slot.acrylic as MdCalibrationAdminSlotDto['acrylic'],
        ferrous: slot.ferrous as MdCalibrationAdminSlotDto['ferrous'],
        ferrousAcrylic: slot.ferrousAcrylic as MdCalibrationAdminSlotDto['ferrousAcrylic'],
        nonFerrous: slot.nonFerrous as MdCalibrationAdminSlotDto['nonFerrous'],
        conditionalMachine:
          slot.conditionalMachine as MdCalibrationAdminSlotDto['conditionalMachine'],
        remarks: slot.remarks,
        photos: photosBySlot.get(slot.id) ?? [],
      };
      const current = slotsBySession.get(slot.sessionId) ?? [];
      current.push(mapped);
      slotsBySession.set(slot.sessionId, current);
    }

    return sessionRows.map((session) => {
      const slots = slotsBySession.get(session.id) ?? [];
      const completedSlots = slots.filter((slot) => slot.status === 'SUBMITTED').length;
      const anyProgress = slots.some((slot) => slot.status !== 'NOT_STARTED');
      const status: MdCalibrationAdminDto['status'] =
        slots.length > 0 && completedSlots === slots.length
          ? 'SUBMITTED'
          : anyProgress
            ? 'IN_PROGRESS'
            : 'NOT_STARTED';

      return {
        ...session,
        scannedAt: session.scannedAt.toISOString(),
        status,
        completedSlots,
        totalSlots: slots.length,
        summary: {
          acrylic: this.summarizePoint(slots, 'acrylic'),
          ferrous: this.summarizePoint(slots, 'ferrous'),
          ferrousAcrylic: this.summarizePoint(slots, 'ferrousAcrylic'),
          nonFerrous: this.summarizePoint(slots, 'nonFerrous'),
          conditionalMachine: this.summarizePoint(slots, 'conditionalMachine'),
        },
        slots,
      };
    });
  }

  private sessionReportBaseQuery() {
    return this.db
      .select({
        id: mdCalibrationSessions.id,
        date: mdCalibrationSessions.calibrationDate,
        scannedAt: mdCalibrationSessions.createdAt,
        serialNumber: mdMachines.serialNumber,
        qrCode: mdMachines.qrCode,
        typeMesin: mdMachines.typeMesin,
        areaCalibration: sql<string | null>`coalesce(${mdMachines.areaCalibration}, ${mdAreas.name})`,
        factory: mdBuildings.name,
        cell: mdCells.name,
        building: mdMachines.building,
        rqcNik: users.nik,
        rqcName: users.name,
      })
      .from(mdCalibrationSessions)
      .innerJoin(mdMachines, eq(mdMachines.id, mdCalibrationSessions.machineId))
      .innerJoin(users, eq(users.id, mdCalibrationSessions.userId))
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .leftJoin(mdAreas, eq(mdAreas.id, mdMachines.areaId));
  }

  async listCalibrationReport(
    query: MdCalibrationAdminQuery,
  ): Promise<PaginatedResult<MdCalibrationAdminDto>> {
    const filters = this.buildSessionReportFilters(query);
    const countResult = await this.db
      .select({ value: count() })
      .from(mdCalibrationSessions)
      .innerJoin(mdMachines, eq(mdMachines.id, mdCalibrationSessions.machineId))
      .innerJoin(users, eq(users.id, mdCalibrationSessions.userId))
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .where(and(...filters));
    const rows = await this.sessionReportBaseQuery()
      .where(and(...filters))
      .orderBy(...this.sessionReportOrder(query.sortBy, query.sortOrder))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    const items = await this.mapAdminSessions(rows);
    return new PaginatedResult(items, query.page, query.limit, countResult[0]?.value ?? 0);
  }

  async listCalibrationFacets(query: MdCalibrationAdminFacetQuery) {
    const filters = this.buildSessionReportFilters(query);
    const rows = await this.sessionReportBaseQuery()
      .where(and(...filters))
      .orderBy(desc(mdCalibrationSessions.calibrationDate));
    const sessions = await this.mapAdminSessions(rows);

    const countOptions = (
      values: string[],
      cmp?: (a: string, b: string) => number,
      labelOf?: (v: string) => string,
    ) => {
      const counts = new Map<string, number>();
      for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
      return [...counts.entries()]
        .sort(([a], [b]) => (cmp ? cmp(a, b) : a.localeCompare(b)))
        .map(([value, total]) => ({
          value,
          ...(labelOf ? { label: labelOf(value) } : {}),
          count: total,
        }));
    };
    const statusLabelMap: Record<string, string> = {
      NOT_STARTED: 'Belum dimulai',
      IN_PROGRESS: 'Berjalan',
      SUBMITTED: 'Selesai',
    };
    return {
      dates: countOptions(sessions.map((s) => s.date), (a, b) => b.localeCompare(a)),
      serials: countOptions(sessions.map((s) => s.serialNumber)),
      factories: countOptions(sessions.map((s) => s.factory ?? s.building ?? '')),
      rqcs: countOptions(sessions.map((s) => s.rqcName)),
      statuses: countOptions(
        sessions.map((s) => s.status),
        undefined,
        (v) => statusLabelMap[v] ?? v,
      ),
    };
  }

  async exportCalibrationReportCsv(query: MdCalibrationAdminQuery): Promise<Buffer> {
    const filters = this.buildSessionReportFilters(query);
    const sessionRows = await this.sessionReportBaseQuery()
      .where(and(...filters))
      .orderBy(
        desc(mdCalibrationSessions.calibrationDate),
        desc(mdCalibrationSessions.createdAt),
        asc(mdMachines.serialNumber),
      );
    const sessions = await this.mapAdminSessions(sessionRows);

    const csvRows: (string | number | null)[][] = [];
    for (const session of sessions) {
      for (const slot of session.slots) {
        csvRows.push([
          session.date,
          session.scannedAt,
          session.serialNumber,
          session.qrCode,
          session.typeMesin,
          session.factory,
          session.cell,
          session.building,
          session.rqcNik,
          session.rqcName,
          `${slot.startTime}-${slot.endTime}`,
          slot.acrylic,
          slot.ferrous,
          slot.ferrousAcrylic,
          slot.nonFerrous,
          slot.conditionalMachine === 'NOT_OK' ? 'NOT OK' : slot.conditionalMachine,
          slot.remarks,
          slot.status,
        ]);
      }
    }

    return toCsv(
      [
        'Tanggal',
        'Waktu Scan',
        'Serial Number',
        'QR Code',
        'Type',
        'Factory',
        'Cell',
        'Building',
        'NIK RQC',
        'Nama RQC',
        'Jam',
        'Acrylic',
        'Ferrous',
        'Ferrous & Acrylic',
        'Non Ferrous',
        'Conditional Machine',
        'Remarks',
        'Status',
      ],
      csvRows,
    );
  }

  async listCalibrationOptions(): Promise<MdCalibrationAdminOptionsDto> {
    const [machines, rqcUsers] = await Promise.all([
      this.db
        .select({
          id: mdMachines.id,
          serialNumber: mdMachines.serialNumber,
          typeMesin: mdMachines.typeMesin,
          factory: mdBuildings.name,
          cell: mdCells.name,
        })
        .from(mdMachines)
        .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
        .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
        .orderBy(asc(mdMachines.serialNumber)),
      this.db
        .select({
          id: users.id,
          nik: users.nik,
          name: users.name,
        })
        .from(users)
        .where(and(eq(users.role, 'RQC'), eq(users.isActive, true)))
        .orderBy(asc(users.name)),
    ]);

    return { machines, users: rqcUsers };
  }

  private async adminCalibrationSession(sessionId: string): Promise<MdCalibrationAdminDto> {
    const rows = await this.sessionReportBaseQuery()
      .where(eq(mdCalibrationSessions.id, sessionId))
      .limit(1);
    const items = await this.mapAdminSessions(rows);
    const item = items[0];
    if (!item) throw new NotFoundException('Data kalibrasi tidak ditemukan');
    return item;
  }

  async createAdminCalibration(
    input: MdCalibrationAdminCreateInput,
  ): Promise<MdCalibrationAdminDto> {
    const sessionId = await this.db.transaction(async (tx) => {
      const [machine] = await tx
        .select({ id: mdMachines.id })
        .from(mdMachines)
        .where(eq(mdMachines.id, input.machineId))
        .limit(1);
      if (!machine) throw new NotFoundException('Mesin Metal Detector tidak ditemukan');

      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);
      if (!user) throw new NotFoundException('User RQC tidak ditemukan');

      const [createdSession] = await tx
        .insert(mdCalibrationSessions)
        .values({
          machineId: input.machineId,
          userId: input.userId,
          calibrationDate: input.date,
        })
        .onConflictDoNothing({
          target: [
            mdCalibrationSessions.machineId,
            mdCalibrationSessions.userId,
            mdCalibrationSessions.calibrationDate,
          ],
        })
        .returning({ id: mdCalibrationSessions.id });

      const [session] = createdSession
        ? [createdSession]
        : await tx
            .select({ id: mdCalibrationSessions.id })
            .from(mdCalibrationSessions)
            .where(
              and(
                eq(mdCalibrationSessions.machineId, input.machineId),
                eq(mdCalibrationSessions.userId, input.userId),
                eq(mdCalibrationSessions.calibrationDate, input.date),
              ),
            )
            .limit(1);
      if (!session) throw new ConflictException('Sesi kalibrasi gagal dibuat');

      await tx
        .insert(mdCalibrationSlots)
        .values(CALIBRATION_HOURS.map((slot) => ({ sessionId: session.id, ...slot })))
        .onConflictDoNothing();

      const [targetSlot] = await tx
        .select({
          id: mdCalibrationSlots.id,
          startedAt: mdCalibrationSlots.startedAt,
          submittedAt: mdCalibrationSlots.submittedAt,
        })
        .from(mdCalibrationSlots)
        .where(
          and(
            eq(mdCalibrationSlots.sessionId, session.id),
            eq(mdCalibrationSlots.number, input.slotNumber),
          ),
        )
        .limit(1);
      if (!targetSlot) throw new NotFoundException('Slot kalibrasi tidak ditemukan');
      if (targetSlot.startedAt || targetSlot.submittedAt) {
        throw new ConflictException(
          'Jadwal kalibrasi pada jam tersebut sudah terisi. Gunakan Ubah untuk mengedit.',
        );
      }

      const now = new Date();
      await tx
        .update(mdCalibrationSlots)
        .set({
          acrylic: input.acrylic,
          ferrous: input.ferrous,
          ferrousAcrylic: input.ferrousAcrylic,
          nonFerrous: input.nonFerrous,
          conditionalMachine: input.conditionalMachine,
          remarks: input.conditionalMachine === 'OK' ? '' : input.remarks,
          startedAt: input.status === 'NOT_STARTED' ? null : now,
          submittedAt: input.status === 'SUBMITTED' ? now : null,
        })
        .where(eq(mdCalibrationSlots.id, targetSlot.id));

      return session.id;
    });

    return this.adminCalibrationSession(sessionId);
  }

  async updateAdminCalibrationSlot(
    slotId: string,
    input: MdCalibrationAdminUpdateInput,
  ): Promise<MdCalibrationAdminDto> {
    const [existing] = await this.db
      .select({
        id: mdCalibrationSlots.id,
        sessionId: mdCalibrationSlots.sessionId,
        startedAt: mdCalibrationSlots.startedAt,
        submittedAt: mdCalibrationSlots.submittedAt,
      })
      .from(mdCalibrationSlots)
      .where(eq(mdCalibrationSlots.id, slotId))
      .limit(1);
    if (!existing) throw new NotFoundException('Data kalibrasi tidak ditemukan');

    const now = new Date();
    const timestamps =
      input.status === 'NOT_STARTED'
        ? { startedAt: null, submittedAt: null }
        : input.status === 'IN_PROGRESS'
          ? { startedAt: existing.startedAt ?? now, submittedAt: null }
          : {
              startedAt: existing.startedAt ?? now,
              submittedAt: existing.submittedAt ?? now,
            };

    await this.db
      .update(mdCalibrationSlots)
      .set({
        acrylic: input.acrylic,
        ferrous: input.ferrous,
        ferrousAcrylic: input.ferrousAcrylic,
        nonFerrous: input.nonFerrous,
        conditionalMachine: input.conditionalMachine,
        remarks: input.conditionalMachine === 'OK' ? '' : input.remarks,
        ...timestamps,
      })
      .where(eq(mdCalibrationSlots.id, slotId));

    return this.adminCalibrationSession(existing.sessionId);
  }

  async removeSession(userId: string, sessionId: string): Promise<{ id: string }> {
    const storageKeys = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: mdCalibrationSessions.id })
        .from(mdCalibrationSessions)
        .where(
          and(
            eq(mdCalibrationSessions.id, sessionId),
            eq(mdCalibrationSessions.userId, userId),
          ),
        )
        .limit(1);
      if (!existing) throw new NotFoundException('Data kalibrasi tidak ditemukan');

      const photos = await tx
        .select({ storageKey: mdCalibrationSlotPhotos.storageKey })
        .from(mdCalibrationSlotPhotos)
        .innerJoin(mdCalibrationSlots, eq(mdCalibrationSlots.id, mdCalibrationSlotPhotos.slotId))
        .where(eq(mdCalibrationSlots.sessionId, sessionId));

      await tx.delete(mdCalibrationSessions).where(eq(mdCalibrationSessions.id, sessionId));
      return photos.map((photo) => photo.storageKey);
    });

    if (storageKeys.length > 0) {
      await this.storage.remove(storageKeys);
    }

    return { id: sessionId };
  }

  async removeAdminCalibration(sessionId: string): Promise<{ id: string }> {
    const storageKeys = await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: mdCalibrationSessions.id })
        .from(mdCalibrationSessions)
        .where(eq(mdCalibrationSessions.id, sessionId))
        .limit(1);
      if (!existing) throw new NotFoundException('Data kalibrasi tidak ditemukan');

      const photos = await tx
        .select({ storageKey: mdCalibrationSlotPhotos.storageKey })
        .from(mdCalibrationSlotPhotos)
        .innerJoin(mdCalibrationSlots, eq(mdCalibrationSlots.id, mdCalibrationSlotPhotos.slotId))
        .where(eq(mdCalibrationSlots.sessionId, sessionId));

      await tx.delete(mdCalibrationSessions).where(eq(mdCalibrationSessions.id, sessionId));
      return photos.map((photo) => photo.storageKey);
    });

    if (storageKeys.length > 0) {
      await this.storage.remove(storageKeys);
    }

    return { id: sessionId };
  }

  async createMachine(input: MdMachineInput): Promise<MdMachineDto> {
    const id = await this.saveMachine(null, input);
    return this.adminMachine(id);
  }

  async updateMachine(id: string, input: MdMachineInput): Promise<MdMachineDto> {
    const savedId = await this.saveMachine(id, input);
    return this.adminMachine(savedId);
  }

  async removeMachine(id: string): Promise<{ id: string }> {
    const [machine] = await this.db
      .select({ id: mdMachines.id })
      .from(mdMachines)
      .where(eq(mdMachines.id, id))
      .limit(1);
    if (!machine) throw new NotFoundException('Mesin Metal Detector tidak ditemukan');

    const [session] = await this.db
      .select({ id: mdCalibrationSessions.id })
      .from(mdCalibrationSessions)
      .where(eq(mdCalibrationSessions.machineId, id))
      .limit(1);
    if (session) {
      throw new ConflictException('Mesin memiliki riwayat kalibrasi dan tidak dapat dihapus');
    }

    const [deleted] = await this.db
      .delete(mdMachines)
      .where(eq(mdMachines.id, id))
      .returning({ id: mdMachines.id });
    if (!deleted) throw new NotFoundException('Mesin Metal Detector tidak ditemukan');
    return deleted;
  }

  private async saveMachine(id: string | null, input: MdMachineInput): Promise<string> {
    try {
      return await this.db.transaction(async (tx) => {
        if (id) {
          const [existing] = await tx
            .select({ id: mdMachines.id })
            .from(mdMachines)
            .where(eq(mdMachines.id, id))
            .limit(1);
          if (!existing) throw new NotFoundException('Mesin Metal Detector tidak ditemukan');
        }

        const buildingId = await resolveMachineName(tx, mdBuildings, input.factory);
        const cellId = await resolveMachineName(tx, mdCells, input.cell);
        const areaId = await resolveMachineName(tx, mdAreas, input.areaCalibration);
        const values = {
          serialNumber: input.serialNumber,
          qrCode: input.qrCode || input.serialNumber,
          typeMesin: input.typeMesin || null,
          areaCalibration: input.areaCalibration || null,
          fileCertification: input.fileCertification || null,
          buildingId,
          cellId,
          areaId,
          building: input.building || null,
        };

        if (id) {
          await tx.update(mdMachines).set(values).where(eq(mdMachines.id, id));
          return id;
        }

        const [created] = await tx
          .insert(mdMachines)
          .values(values)
          .returning({ id: mdMachines.id });
        if (!created) throw new ConflictException('Mesin Metal Detector gagal disimpan');
        return created.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Serial Number atau QR Code sudah digunakan');
      }
      throw error;
    }
  }

  private async adminMachine(id: string): Promise<MdMachineDto> {
    const [machine] = await this.db
      .select({
        id: mdMachines.id,
        serialNumber: mdMachines.serialNumber,
        qrCode: mdMachines.qrCode,
        typeMesin: mdMachines.typeMesin,
        areaCalibration: sql<string | null>`coalesce(${mdMachines.areaCalibration}, ${mdAreas.name})`,
        fileCertification: mdMachines.fileCertification,
        image: mdMachines.image,
        barcode: mdMachines.barcode,
        barcodeViewReport: mdMachines.barcodeViewReport,
        factory: mdBuildings.name,
        cell: mdCells.name,
        building: mdMachines.building,
      })
      .from(mdMachines)
      .leftJoin(mdBuildings, eq(mdBuildings.id, mdMachines.buildingId))
      .leftJoin(mdCells, eq(mdCells.id, mdMachines.cellId))
      .leftJoin(mdAreas, eq(mdAreas.id, mdMachines.areaId))
      .where(eq(mdMachines.id, id))
      .limit(1);
    if (!machine) throw new NotFoundException('Mesin Metal Detector tidak ditemukan');
    return machine;
  }

  machineTemplate(format: 'csv' | 'xlsx'): Buffer {
    const headers = [
      'SERIAL NUMBER',
      'TYPE MESIN',
      'AREA CALIBRATION',
      'FACTORY',
      'BUILDING',
      'CELL',
      'QR CODE',
      'BARCODE',
    ];
    const sample = [
      ['SN-MD-001', 'HD-380E', 'Assembly', 'Factory 1', 'F1', 'Cell 01', 'SN-MD-001', ''],
    ];
    return format === 'xlsx' ? toXlsx(headers, sample, 'Mesin MD') : toCsv(headers, sample);
  }

  async importMachines(
    file: Buffer | undefined,
  ): Promise<{ added: number; updated: number; skipped: number }> {
    if (!file || file.length === 0) {
      throw new BadRequestException('File CSV atau Excel wajib dilampirkan');
    }

    const isXlsx = file.length >= 4 && file[0] === 0x50 && file[1] === 0x4b;
    let rows: Record<string, string>[];
    if (isXlsx) {
      try {
        rows = readFirstSheet(file);
      } catch (error) {
        throw new BadRequestException(
          error instanceof Error ? error.message : 'File Excel tidak dapat dibaca',
        );
      }
    } else {
      const csvRows = readCsv(decodeCsv(file));
      if (csvRows.length === 0) throw new BadRequestException('File CSV kosong');
      const keys = Object.keys(csvRows[0]!);
      const colName = (idx: number) => {
        let n = idx + 1;
        let out = '';
        while (n > 0) {
          out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
          n = Math.floor((n - 1) / 26);
        }
        return out;
      };
      const headerRow: Record<string, string> = {};
      keys.forEach((k, idx) => {
        headerRow[colName(idx)] = k;
      });
      rows = [
        headerRow,
        ...csvRows.map((row) => {
          const mapped: Record<string, string> = {};
          keys.forEach((k, idx) => {
            mapped[colName(idx)] = row[k] ?? '';
          });
          return mapped;
        }),
      ];
    }
    const headerRowIndex = rows.findIndex((row) => Object.values(row).some((value) => value.trim()));
    if (headerRowIndex < 0) throw new BadRequestException('Sheet Excel kosong');

    const headers = rows[headerRowIndex]!;
    const columnName = (column: string) => {
      let number = 0;
      for (const char of column) number = number * 26 + char.charCodeAt(0) - 64;
      return number - 1;
    };
    const aliases: Record<string, string> = {
      type: 'type_mesin',
      area_calibration: 'area',
      serial_numb: 'serial_number',
      'serial_no': 'serial_number',
      'barcode_view_report': 'barcode_view_report',
    };
    const headerByIndex = new Map(
      Object.entries(headers).map(([column, name]) => {
        const normalized = name.trim().toLowerCase().replace(/[\s-]+/g, '_');
        return [columnName(column), aliases[normalized] ?? normalized];
      }),
    );
    const indexByHeader = new Map([...headerByIndex].map(([index, name]) => [name, index]));
    if (!indexByHeader.has('serial_number')) {
      throw new BadRequestException('Kolom "SERIAL NUMB" atau "serial_number" wajib tersedia di Excel');
    }

    const importedRows: MachineRow[] = rows
      .slice(headerRowIndex + 1)
      .map((row, index) => {
        const values = Object.entries(row);
        const at = (name: string) => {
          const targetIndex = indexByHeader.get(name);
          return targetIndex === undefined
            ? ''
            : (values.find(([column]) => columnName(column) === targetIndex)?.[1] ?? '').trim();
        };
        const serialNumber = serialNumberText(at('serial_number'));
        const barcode = at('barcode');
        const factory = at('factory') || (!indexByHeader.has('factory') ? at('building') : '');
        const areaCalibration = at('area') || at('area_calibration');
        const building = indexByHeader.has('factory') ? at('building') : '';
        return {
          serialNumber,
          qrCode: at('qr_code') || barcode || serialNumber,
          barcode,
          barcodeViewReport: at('barcode_view_report') || null,
          typeMesin: at('type_mesin') || null,
          areaCalibration: areaCalibration || null,
          fileCertification: at('file_certification') || null,
          image: at('image') || null,
          factory: factory && factory !== '-' ? factory : null,
          cell: excelCellText(at('cell')) || null,
          building: building && building !== '-' ? building : null,
          row: headerRowIndex + index + 2,
        };
      })
      .filter((row) => Object.values(row).some((value) => typeof value === 'string' && value));

    const skipped = importedRows.filter((row) => !row.serialNumber).length;
    const machines = importedRows.filter((row) => row.serialNumber);
    if (machines.length === 0) throw new BadRequestException('Tidak ada serial number mesin pada Excel');
    const seenQr = new Map<string, string>();
    const seenSerial = new Set<string>();
    for (const row of machines) {
      if (seenSerial.has(row.serialNumber)) {
        throw new BadRequestException(`Serial number duplikat pada baris ${row.row}`);
      }
      seenSerial.add(row.serialNumber);
      const existingSerial = seenQr.get(row.qrCode);
      if (existingSerial && existingSerial !== row.serialNumber) {
        throw new BadRequestException(`QR code duplikat pada baris ${row.row}`);
      }
      seenQr.set(row.qrCode, row.serialNumber);
      const lengthLimits: [string, string, number][] = [
        ['serial_number', row.serialNumber, 100],
        ['qr_code', row.qrCode, 255],
        ['type_mesin', row.typeMesin ?? '', 100],
        ['area_calibration', row.areaCalibration ?? '', 100],
        ['factory', row.factory ?? '', 100],
        ['cell', row.cell ?? '', 100],
        ['building', row.building ?? '', 100],
        ['barcode', row.barcode, 255],
      ];
      const tooLong = lengthLimits.find(([, value, max]) => value.length > max);
      if (tooLong) {
        throw new BadRequestException(
          `Nilai kolom "${tooLong[0]}" melebihi ${tooLong[2]} karakter pada baris ${row.row}`,
        );
      }
    }

    let added = 0;
    let updated = 0;
    await this.db.transaction(async (tx) => {
      const buildings = await tx.select({ id: mdBuildings.id, name: mdBuildings.name }).from(mdBuildings);
      const areas = await tx.select({ id: mdAreas.id, name: mdAreas.name }).from(mdAreas);
      const buildingsByName = new Map(buildings.map((item) => [item.name.toLowerCase(), item.id]));
      const areasByName = new Map(areas.map((item) => [item.name.toLowerCase(), item.id]));

      for (const row of machines) {
        let buildingId: string | null = null;
        if (row.factory) {
          buildingId = buildingsByName.get(normalizedName(row.factory)) ?? null;
          if (!buildingId) {
            const [factory] = await tx
              .insert(mdBuildings)
              .values({ name: row.factory })
              .onConflictDoNothing()
              .returning({ id: mdBuildings.id });
            const [savedFactory] = factory
              ? [factory]
              : await tx
                  .select({ id: mdBuildings.id })
                  .from(mdBuildings)
                  .where(eq(mdBuildings.name, row.factory))
                  .limit(1);
            if (!savedFactory) {
              throw new ConflictException(`Factory "${row.factory}" tidak dapat disimpan`);
            }
            buildingId = savedFactory.id;
            buildingsByName.set(normalizedName(row.factory), buildingId);
          }
        }

        const areaId = row.areaCalibration
          ? (areasByName.get(normalizedName(row.areaCalibration)) ?? null)
          : null;
        let cellId: string | null = null;
        if (row.cell) {
          const [cell] = await tx
            .insert(mdCells)
            .values({ name: row.cell })
            .onConflictDoNothing()
            .returning({ id: mdCells.id });
          const [savedCell] = cell
            ? [cell]
            : await tx.select({ id: mdCells.id }).from(mdCells).where(eq(mdCells.name, row.cell)).limit(1);
          if (!savedCell) throw new ConflictException(`Cell "${row.cell}" tidak dapat disimpan`);
          cellId = savedCell.id;
        }

        const [qrOwner] = await tx
          .select({ serialNumber: mdMachines.serialNumber })
          .from(mdMachines)
          .where(eq(mdMachines.qrCode, row.qrCode))
          .limit(1);
        if (qrOwner && qrOwner.serialNumber !== row.serialNumber) {
          throw new BadRequestException(`QR code sudah digunakan oleh mesin lain (baris ${row.row})`);
        }

        const [existing] = await tx
          .select({ id: mdMachines.id })
          .from(mdMachines)
          .where(eq(mdMachines.serialNumber, row.serialNumber))
          .limit(1);
        await tx
          .insert(mdMachines)
          .values({
            serialNumber: row.serialNumber,
            qrCode: row.qrCode,
            typeMesin: row.typeMesin,
            areaCalibration: row.areaCalibration,
            fileCertification: row.fileCertification,
            image: row.image,
            barcode: row.barcode || null,
            barcodeViewReport: row.barcodeViewReport,
            buildingId,
            cellId,
            areaId,
            building: row.building,
          })
          .onConflictDoUpdate({
            target: mdMachines.serialNumber,
            set: {
              qrCode: row.qrCode,
              typeMesin: row.typeMesin,
              areaCalibration: row.areaCalibration,
              fileCertification: row.fileCertification,
              image: row.image,
              barcode: row.barcode || null,
              barcodeViewReport: row.barcodeViewReport,
              buildingId,
              cellId,
              areaId,
              building: row.building,
            },
          });
        if (existing) updated += 1;
        else added += 1;
      }
    });
    return { added, updated, skipped };
  }
}
