import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, asc, count, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { ReadStream } from 'node:fs';
import { MAX_PHOTOS_PER_ITEM, type MdCalibrationSessionDto, type MdMachineLookupDto } from '@rqc/shared';
import type { MdCalibrationSlotInput, AdminListQuery } from '@rqc/validation';
import type { MdMachineDto } from '@rqc/shared';

import type { Env } from '../../config/env.validation.js';
import { DRIZZLE, type Database } from '../../database/database.provider.js';
import { PaginatedResult } from '../../common/paginated-result.js';
import {
  mdAreas,
  mdBuildings,
  mdCalibrationSessions,
  mdCalibrationSlotPhotos,
  mdCalibrationSlots,
  mdCells,
  mdMachines,
} from '../../database/schema/index.js';
import { readFirstSheet } from '../../database/seed/xlsx-reader.js';
import { FileStorageService } from '../file-storage/file-storage.service.js';

const CALIBRATION_HOURS = Array.from({ length: 10 }, (_, index) => {
  const start = 7 + index;
  return {
    number: index + 1,
    startTime: `${String(start).padStart(2, '0')}:00`,
    endTime: `${String(start + 1).padStart(2, '0')}:00`,
  };
});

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
      .where(or(eq(mdMachines.qrCode, code), eq(mdMachines.serialNumber, code)))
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

    const slots = await this.db
      .select()
      .from(mdCalibrationSlots)
      .where(eq(mdCalibrationSlots.sessionId, sessionId))
      .orderBy(asc(mdCalibrationSlots.number));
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
        status: slot.submittedAt ? 'SUBMITTED' : slot.startedAt ? 'IN_PROGRESS' : 'NOT_STARTED',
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
        submittedAt: mdCalibrationSlots.submittedAt,
        sessionId: mdCalibrationSessions.id,
      })
      .from(mdCalibrationSlots)
      .innerJoin(mdCalibrationSessions, eq(mdCalibrationSessions.id, mdCalibrationSlots.sessionId))
      .where(and(eq(mdCalibrationSlots.id, slotId), eq(mdCalibrationSessions.userId, userId)))
      .limit(1);
    if (!slot) throw new NotFoundException('Slot kalibrasi tidak ditemukan');
    if (!slot.startedAt || slot.submittedAt) {
      throw new ConflictException('Foto hanya dapat ditambahkan pada slot yang sedang dikerjakan');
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

  async importMachines(
    file: Buffer | undefined,
  ): Promise<{ added: number; updated: number; skipped: number }> {
    if (!file) throw new BadRequestException('File Excel wajib dilampirkan');

    let rows: Record<string, string>[];
    try {
      rows = readFirstSheet(file);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'File Excel tidak dapat dibaca',
      );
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
