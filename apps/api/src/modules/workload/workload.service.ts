import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  canAccessChecklistType,
  type ChecklistDto,
  checklistMenuByType,
  checklistMenuForArea,
  type ChecklistSummaryDto,
  type ChecklistType,
  type DefectOptionDto,
  isAllArea,
  isBottomBuilding,
  isInhouseBuilding,
  MAX_FINDINGS_PER_ITEM,
  MAX_PHOTOS_PER_FINDING,
  MAX_PHOTOS_PER_ITEM,
  type ModelOptionDto,
  type PoOptionDto,
  poCellCode,
  type TodayDto,
} from '@rqc/shared';
import type {
  AddCellsInput,
  HistoryQuery,
  UpdateCellInput,
  UpdateFindingInput,
  UpdateItemInput,
} from '@rqc/validation';
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lte, sql } from 'drizzle-orm';

import { PaginatedResult } from '../../common/paginated-result.js';
import type { Env } from '../../config/env.validation.js';
import { DRIZZLE, type Database, type Transaction } from '../../database/database.provider.js';
import {
  activities,
  activitySchedules,
  cells,
  checklistItems,
  checklistItemPhotos,
  dailyCellChecks,
  dailyChecklists,
  defectMasters,
  defectPhotos,
  factories,
  poMasters,
  users,
  validationFindings,
} from '../../database/schema/index.js';
import { FileStorageService } from '../file-storage/file-storage.service.js';
import { ChecklistReader } from './checklist.reader.js';
import { combineResults, remarksAllowed, requiresDefect } from './item-issues.js';

interface Owner {
  checklistId: string;
  cellCheckId: string;
}

/** Menemukan checklist dan Cell pemilik suatu data anak, atau 404. */
type Locate = (tx: Transaction) => Promise<Owner>;

function found<T>(row: T | undefined): T {
  // Data milik orang lain dan data yang tidak ada sengaja tidak dibedakan.
  if (row === undefined) throw new NotFoundException('Data tidak ditemukan');
  return row;
}

@Injectable()
export class WorkloadService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly reader: ChecklistReader,
    private readonly storage: FileStorageService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private todayDate(): string {
    // Locale en-CA menghasilkan YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: this.config.get('APP_TIMEZONE', { infer: true }),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  async today(userId: string, requestedType?: ChecklistType): Promise<TodayDto> {
    const date = this.todayDate();
    const [user] = await this.db
      .select({ area: users.area, building: users.building })
      .from(users)
      .where(eq(users.id, userId));
    const allArea = isAllArea(user?.area);
    const activeType =
      requestedType && canAccessChecklistType(user?.area, user?.building, requestedType)
        ? requestedType
        : allArea
          ? undefined
          : checklistMenuForArea(user?.area, user?.building)?.type;

    const todayRows = await this.db
      .select({ id: dailyChecklists.id, checklistType: dailyChecklists.checklistType })
      .from(dailyChecklists)
      .where(and(eq(dailyChecklists.userId, userId), eq(dailyChecklists.checklistDate, date)));
    const allChecklists = await this.reader.load(todayRows.map((row) => row.id));
    const checklist = activeType
      ? (allChecklists.find((item) => item.checklistType === activeType) ?? null)
      : (allChecklists[0] ?? null);

    const allFactories = await this.db.select().from(factories).orderBy(asc(factories.id));
    const isBottomType =
      activeType === 'BOTTOM_HOTPRESS' ||
      activeType === 'BOTTOM_STOCKFIT' ||
      activeType === 'BOTTOM_ROLLING_COMPOUND' ||
      (!activeType && (user?.building ?? '').toLowerCase().startsWith('bottom'));
    const isInhouseType =
      activeType === 'INHOUSE_NOSEW' ||
      activeType === 'INHOUSE_PRINTING' ||
      activeType === 'INHOUSE_HF_WELDING' ||
      (!activeType && (user?.building ?? '').toLowerCase().startsWith('inhouse'));

    const factoryOptions =
      !activeType && allArea
        ? allFactories
        : allFactories.filter((factory) => {
            const name = factory.name.toLowerCase();
            if (isInhouseType) return name === 'inhouse';
            if (isBottomType) return name.startsWith('bottom');
            return !name.startsWith('bottom') && name !== 'inhouse';
          });

    return { date, checklist, checklists: allChecklists, factories: factoryOptions };
  }

  async getOne(userId: string, checklistId: string): Promise<ChecklistDto> {
    const [row] = await this.db
      .select({ id: dailyChecklists.id })
      .from(dailyChecklists)
      .where(and(eq(dailyChecklists.id, checklistId), eq(dailyChecklists.userId, userId)));
    found(row);

    const [checklist] = await this.reader.load([checklistId]);
    return found(checklist);
  }

  async history(
    userId: string,
    { from, to, status, page, limit }: HistoryQuery,
  ): Promise<PaginatedResult<ChecklistSummaryDto>> {
    const where = and(
      eq(dailyChecklists.userId, userId),
      from ? gte(dailyChecklists.checklistDate, from) : undefined,
      to ? lte(dailyChecklists.checklistDate, to) : undefined,
      status ? eq(dailyChecklists.status, status) : undefined,
    );

    const [total] = await this.db.select({ value: count() }).from(dailyChecklists).where(where);
    const rows = await this.db
      .select({ id: dailyChecklists.id })
      .from(dailyChecklists)
      .where(where)
      .orderBy(desc(dailyChecklists.checklistDate))
      .limit(limit)
      .offset((page - 1) * limit);

    const checklists = await this.reader.load(rows.map((row) => row.id));
    const summaries = checklists
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((checklist): ChecklistSummaryDto => {
        const items = checklist.cells.flatMap((cell) => cell.blocks.flatMap((block) => block.items));
        return {
          id: checklist.id,
          date: checklist.date,
          checklistType: checklist.checklistType,
          status: checklist.status,
          submittedAt: checklist.submittedAt,
          cells: checklist.cells.map((cell) => {
            const cellItems = cell.blocks.flatMap((block) => block.items);
            return {
              id: cell.id,
              factoryName: cell.factoryName,
              cellNumber: cell.cellNumber,
              submittedAt: cell.submittedAt,
              totalPoints: cellItems.length,
              completedPoints: cellItems.filter((item) => item.issues.length === 0).length,
              notOkPoints: cellItems.filter((item) => item.result === 'NOT_OK').length,
            };
          }),
          totalPoints: items.length,
          completedPoints: items.filter((item) => item.issues.length === 0).length,
          notOkPoints: items.filter((item) => item.result === 'NOT_OK').length,
        };
      });

    return new PaginatedResult(summaries, page, limit, total?.value ?? 0);
  }

  /** Mengunci checklist milik pengguna agar perubahan tidak balapan dengan pengiriman. */
  private async lockChecklist(tx: Transaction, userId: string, checklistId: string): Promise<void> {
    const [checklist] = await tx
      .select({ id: dailyChecklists.id })
      .from(dailyChecklists)
      .where(and(eq(dailyChecklists.id, checklistId), eq(dailyChecklists.userId, userId)))
      .for('update');
    found(checklist);
  }

  /** Mengunci checklist lalu memastikan Cell belum dikirim. */
  private async lockCell(tx: Transaction, userId: string, owner: Owner): Promise<void> {
    await this.lockChecklist(tx, userId, owner.checklistId);

    const [cell] = await tx
      .select({ submittedAt: dailyCellChecks.submittedAt })
      .from(dailyCellChecks)
      .where(eq(dailyCellChecks.id, owner.cellCheckId));
    if (found(cell).submittedAt) {
      throw new ConflictException('Cell sudah dikirim dan tidak dapat diubah');
    }
  }

  /** Checklist terkirim bila semua Cell-nya sudah dikirim. */
  private async refreshStatus(tx: Transaction, checklistId: string): Promise<void> {
    const [open] = await tx
      .select({ value: count() })
      .from(dailyCellChecks)
      .where(
        and(eq(dailyCellChecks.dailyChecklistId, checklistId), isNull(dailyCellChecks.submittedAt)),
      );
    const allSent = !open?.value;

    await tx
      .update(dailyChecklists)
      .set(
        allSent
          ? { status: 'SUBMITTED', submittedAt: new Date() }
          : { status: 'DRAFT', submittedAt: null },
      )
      .where(eq(dailyChecklists.id, checklistId));
  }

  private async mutate(
    userId: string,
    locate: Locate,
    action: (tx: Transaction, owner: Owner) => Promise<void>,
  ): Promise<ChecklistDto> {
    const checklistId = await this.db.transaction(async (tx) => {
      const owner = await locate(tx);
      await this.lockCell(tx, userId, owner);
      await action(tx, owner);
      return owner.checklistId;
    });

    return this.getOne(userId, checklistId);
  }

  private ofCell(cellCheckId: string): Locate {
    return async (tx) => {
      const [row] = await tx
        .select({ checklistId: dailyCellChecks.dailyChecklistId })
        .from(dailyCellChecks)
        .where(eq(dailyCellChecks.id, cellCheckId));
      return { checklistId: found(row).checklistId, cellCheckId };
    };
  }

  private ofItem(itemId: string): Locate {
    return async (tx) => {
      const [row] = await tx
        .select({ checklistId: dailyCellChecks.dailyChecklistId, cellCheckId: dailyCellChecks.id })
        .from(checklistItems)
        .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
        .where(eq(checklistItems.id, itemId));
      return found(row);
    };
  }

  private ofFinding(findingId: string): Locate {
    return async (tx) => {
      const [row] = await tx
        .select({ itemId: validationFindings.checklistItemId })
        .from(validationFindings)
        .where(eq(validationFindings.id, findingId));
      return this.ofItem(found(row).itemId)(tx);
    };
  }

  private ofPhoto(photoId: string): Locate {
    return async (tx) => {
      const [row] = await tx
        .select({ findingId: defectPhotos.validationFindingId })
        .from(defectPhotos)
        .where(eq(defectPhotos.id, photoId));
      return this.ofFinding(found(row).findingId)(tx);
    };
  }

  private ofItemPhoto(photoId: string): Locate {
    return async (tx) => {
      const [row] = await tx
        .select({ itemId: checklistItemPhotos.checklistItemId })
        .from(checklistItemPhotos)
        .where(eq(checklistItemPhotos.id, photoId));
      return this.ofItem(found(row).itemId)(tx);
    };
  }

  /** Membuat checklist hari ini bila belum ada, lalu menambahkan Cell yang dipilih. */
  async addCells(userId: string, input: AddCellsInput): Promise<ChecklistDto> {
    const date = this.todayDate();

    const checklistId = await this.db.transaction(async (tx) => {
      const [user] = await tx
        .select({ area: users.area, building: users.building })
        .from(users)
        .where(eq(users.id, userId));
      const canSwitch =
        isAllArea(user?.area) ||
        isBottomBuilding(user?.building) ||
        isInhouseBuilding(user?.building);
      const menu =
        canSwitch &&
        input.checklistType &&
        canAccessChecklistType(user?.area, user?.building, input.checklistType)
          ? checklistMenuByType(input.checklistType)
          : checklistMenuForArea(user?.area, user?.building);
      if (!menu) {
        throw new UnprocessableEntityException(
          `Area "${user?.area || '-'}" tidak memiliki checklist RQC.`,
        );
      }

      await tx
        .insert(dailyChecklists)
        .values({ userId, checklistDate: date, checklistType: menu.type })
        .onConflictDoNothing();
      const [checklist] = await tx
        .select({ id: dailyChecklists.id, checklistType: dailyChecklists.checklistType })
        .from(dailyChecklists)
        .where(
          and(
            eq(dailyChecklists.userId, userId),
            eq(dailyChecklists.checklistDate, date),
            eq(dailyChecklists.checklistType, menu.type),
          ),
        );
      const { id, checklistType } = found(checklist);
      await this.lockChecklist(tx, userId, id);

      const schedules = await tx
        .select({ schedule: activitySchedules, activity: activities })
        .from(activitySchedules)
        .innerJoin(activities, eq(activities.id, activitySchedules.activityId))
        .where(
          and(eq(activitySchedules.isActive, true), eq(activities.checklistType, checklistType)),
        );
      if (schedules.length === 0) {
        throw new UnprocessableEntityException(
          `Master checklist ${menu.label} belum diisi. Hubungi Admin.`,
        );
      }

      const factoryIds = (await tx.select({ id: factories.id }).from(factories)).map((f) => f.id);

      for (const { factoryId, cellNumber } of input.cells) {
        if (!factoryIds.includes(factoryId)) {
          throw new UnprocessableEntityException('Factory tidak ditemukan');
        }

        await tx.insert(cells).values({ factoryId, number: cellNumber }).onConflictDoNothing();
        const [cell] = await tx
          .select({ id: cells.id })
          .from(cells)
          .where(and(eq(cells.factoryId, factoryId), eq(cells.number, cellNumber)));

        const [created] = await tx
          .insert(dailyCellChecks)
          .values({ dailyChecklistId: id, cellId: found(cell).id })
          .onConflictDoNothing()
          .returning({ id: dailyCellChecks.id });
        if (!created) continue;

        await tx.insert(checklistItems).values(
          schedules.map(({ schedule, activity }) => ({
            dailyCellCheckId: created.id,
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

      // Cell baru belum dikirim, jadi checklist kembali berstatus draft.
      await this.refreshStatus(tx, id);
      return id;
    });

    return this.getOne(userId, checklistId);
  }

  private async photoKeys(tx: Transaction, findingIds: string[]): Promise<string[]> {
    const rows = await tx
      .select({ key: defectPhotos.storageKey })
      .from(defectPhotos)
      .where(inArray(defectPhotos.validationFindingId, findingIds));
    return rows.map((row) => row.key);
  }

  private async itemPhotoKeys(tx: Transaction, itemIds: string[]): Promise<string[]> {
    if (itemIds.length === 0) return [];
    const rows = await tx
      .select({ key: checklistItemPhotos.storageKey })
      .from(checklistItemPhotos)
      .where(inArray(checklistItemPhotos.checklistItemId, itemIds));
    return rows.map((row) => row.key);
  }

  /** Menghapus satu Cell. Checklist tanpa Cell ikut dihapus (hasilnya null). */
  async removeCell(userId: string, cellCheckId: string): Promise<ChecklistDto | null> {
    const { checklistId, keys, empty } = await this.db.transaction(async (tx) => {
      const owner = await this.ofCell(cellCheckId)(tx);
      await this.lockCell(tx, userId, owner);
      const id = owner.checklistId;

      const findingRows = await tx
        .select({ id: validationFindings.id })
        .from(validationFindings)
        .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
        .where(eq(checklistItems.dailyCellCheckId, cellCheckId));
      const itemRows = await tx
        .select({ id: checklistItems.id })
        .from(checklistItems)
        .where(eq(checklistItems.dailyCellCheckId, cellCheckId));
      const findingKeys = await this.photoKeys(
        tx,
        findingRows.map((row) => row.id),
      );
      const itemKeys = await this.itemPhotoKeys(
        tx,
        itemRows.map((row) => row.id),
      );

      await tx.delete(dailyCellChecks).where(eq(dailyCellChecks.id, cellCheckId));

      const [remaining] = await tx
        .select({ value: count() })
        .from(dailyCellChecks)
        .where(eq(dailyCellChecks.dailyChecklistId, id));
      const noCellsLeft = !remaining?.value;
      if (noCellsLeft) await tx.delete(dailyChecklists).where(eq(dailyChecklists.id, id));
      else await this.refreshStatus(tx, id);

      return { checklistId: id, keys: [...findingKeys, ...itemKeys], empty: noCellsLeft };
    });

    await this.storage.remove(keys);
    return empty ? null : this.getOne(userId, checklistId);
  }

  /** Model dipilih dari master global; dukung juga PO ID dari client versi sebelumnya. */
  updateCell(userId: string, cellCheckId: string, input: UpdateCellInput): Promise<ChecklistDto> {
    return this.mutate(userId, this.ofCell(cellCheckId), async (tx) => {
      let values = { poNumber: '', article: '', model: '', destination: '' };

      if ('area' in input && 'models' in input) {
        const uniqueModels = [...new Set(input.models.map((item) => item.trim()).filter(Boolean))];
        if (uniqueModels.length > 0) {
          const foundModels = await tx
            .selectDistinct({ model: poMasters.model })
            .from(poMasters)
            .where(inArray(poMasters.model, uniqueModels));
          const foundSet = new Set(foundModels.map((item) => item.model));
          const missing = uniqueModels.find((item) => !foundSet.has(item));
          if (missing) {
            throw new UnprocessableEntityException(`Model "${missing}" tidak ditemukan di master`);
          }
        }
        const [current] = await tx
          .select({
            areaModels: dailyCellChecks.areaModels,
            model: dailyCellChecks.model,
          })
          .from(dailyCellChecks)
          .where(eq(dailyCellChecks.id, cellCheckId));
        const splitList = (text: string | undefined) =>
          text
            ? text
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean)
            : [];
        const prevAssigned = new Set(
          Object.values(current?.areaModels ?? {}).flatMap((text) => splitList(text)),
        );
        const unassigned = splitList(current?.model).filter((m) => !prevAssigned.has(m));
        const nextAreaModels: Record<string, string> = { ...(current?.areaModels ?? {}) };
        if (uniqueModels.length > 0) {
          nextAreaModels[input.area] = uniqueModels.join(', ');
        } else {
          delete nextAreaModels[input.area];
        }
        const allModels = [
          ...new Set([
            ...Object.values(nextAreaModels).flatMap((text) => splitList(text)),
            ...unassigned,
          ]),
        ];
        await tx
          .update(dailyCellChecks)
          .set({
            areaModels: nextAreaModels,
            model: allModels.join(', '),
          })
          .where(eq(dailyCellChecks.id, cellCheckId));
        return;
      }

      if ('models' in input) {
        const uniqueModels = [...new Set(input.models.map((item) => item.trim()).filter(Boolean))];
        if (uniqueModels.length > 0) {
          const foundModels = await tx
            .selectDistinct({ model: poMasters.model })
            .from(poMasters)
            .where(inArray(poMasters.model, uniqueModels));
          const foundSet = new Set(foundModels.map((item) => item.model));
          const missing = uniqueModels.find((item) => !foundSet.has(item));
          if (missing) {
            throw new UnprocessableEntityException(`Model "${missing}" tidak ditemukan di master`);
          }
          values = { poNumber: '', article: '', model: uniqueModels.join(', '), destination: '' };
        }
      } else if ('model' in input) {
        if (input.model !== null) {
          const [model] = await tx
            .select({ model: poMasters.model })
            .from(poMasters)
            .where(eq(poMasters.model, input.model))
            .limit(1);
          if (!model) throw new UnprocessableEntityException('Model tidak ditemukan di master');
          values = { poNumber: '', article: '', model: model.model, destination: '' };
        }
      } else if (input.poMasterId !== null) {
        const [po] = await tx
          .select({
            poNumber: poMasters.poNumber,
            article: poMasters.article,
            model: poMasters.model,
            destination: poMasters.destination,
          })
          .from(poMasters)
          .where(eq(poMasters.id, input.poMasterId));
        if (!po) throw new UnprocessableEntityException('PO tidak ditemukan di master');
        values = po;
      }

      await tx.update(dailyCellChecks).set(values).where(eq(dailyCellChecks.id, cellCheckId));
    });
  }

  /** Daftar Model unik dari seluruh master, tidak dibatasi Factory atau Cell. */
  async modelOptions(
    userId: string,
    cellCheckId: string,
    query: string,
  ): Promise<ModelOptionDto[]> {
    const [cell] = await this.db
      .select({ id: dailyCellChecks.id })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .where(and(eq(dailyCellChecks.id, cellCheckId), eq(dailyChecklists.userId, userId)));
    found(cell);

    if (!query) {
      return this.db
        .selectDistinct({ model: poMasters.model })
        .from(poMasters)
        .orderBy(asc(poMasters.model))
        .limit(50);
    }
    const prefix = query.replace(/[%_\\]/g, '');
    return this.db
      .selectDistinct({ model: poMasters.model })
      .from(poMasters)
      .where(ilike(poMasters.model, `${prefix}%`))
      .orderBy(asc(poMasters.model))
      .limit(20);
  }

  /** Endpoint lama: pilihan PO tetap dibatasi dan diurutkan menurut Factory/Cell. */
  async poOptions(userId: string, cellCheckId: string, query: string): Promise<PoOptionDto[]> {
    const [cell] = await this.db
      .select({ factoryName: factories.name, cellNumber: cells.number })
      .from(dailyCellChecks)
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(and(eq(dailyCellChecks.id, cellCheckId), eq(dailyChecklists.userId, userId)));
    const { factoryName, cellNumber } = found(cell);
    const code = poCellCode(factoryName, cellNumber);

    const columns = {
      id: poMasters.id,
      poNumber: poMasters.poNumber,
      article: poMasters.article,
      model: poMasters.model,
      destination: poMasters.destination,
      cellCode: poMasters.cellCode,
    };

    if (!query) {
      return this.db
        .select(columns)
        .from(poMasters)
        .where(eq(poMasters.cellCode, code))
        .orderBy(asc(poMasters.model), asc(poMasters.poNumber), asc(poMasters.article))
        .limit(50);
    }

    // Karakter wildcard LIKE dari isian dibuang agar pencarian model tetap aman.
    const prefix = query.replace(/[%_\\]/g, '');
    return this.db
      .select(columns)
      .from(poMasters)
      .where(ilike(poMasters.model, `${prefix}%`))
      .orderBy(desc(sql`${poMasters.cellCode} = ${code}`), asc(poMasters.model))
      .limit(20);
  }

  defects(): Promise<DefectOptionDto[]> {
    return this.db
      .select({
        area: defectMasters.area,
        name: defectMasters.name,
        description: defectMasters.description,
      })
      .from(defectMasters)
      .orderBy(asc(defectMasters.area), asc(defectMasters.name));
  }

  async updateItem(
    userId: string,
    itemId: string,
    input: UpdateItemInput,
  ): Promise<ChecklistDto> {
    let removedPhotoKeys: string[] = [];
    const checklist = await this.mutate(userId, this.ofItem(itemId), async (tx) => {
      const [current] = await tx
        .select({
          type: checklistItems.type,
          details: checklistItems.details,
          detailResults: checklistItems.detailResults,
          result: checklistItems.result,
          remarks: checklistItems.remarks,
          supervisor: checklistItems.supervisor,
          improvementNotes: checklistItems.improvementNotes,
        })
        .from(checklistItems)
        .where(eq(checklistItems.id, itemId));
      const { type, details, ...existing } = found(current);
      const hasDetails = details.length > 0;

      let { detailResults, result } = existing;
      if (input.detail) {
        if (input.detail.index >= details.length) {
          throw new UnprocessableEntityException('Sub-point tidak ditemukan');
        }
        detailResults = details.map((_, index) =>
          index === input.detail!.index ? input.detail!.result : (detailResults[index] ?? null),
        );
        result = combineResults(detailResults);
      } else if (input.result) {
        if (hasDetails) {
          throw new UnprocessableEntityException('Pilih hasil untuk setiap sub-point');
        }
        result = input.result;
      }

      const remarks = input.remarks ?? existing.remarks;
      const supervisor = input.supervisor ?? existing.supervisor;
      const improvementNotes = input.improvementNotes ?? existing.improvementNotes;
      const allowed = remarksAllowed(type, result);
      await tx
        .update(checklistItems)
        .set({
          detailResults,
          result,
          // Remarks dan pengawas yang tidak berlaku untuk hasil ini dikosongkan.
          remarks: allowed ? remarks : '',
          supervisor: allowed ? supervisor : '',
          improvementNotes: result === 'NOT_OK' ? improvementNotes : '',
        })
        .where(eq(checklistItems.id, itemId));

      if (result !== 'NOT_OK') {
        const removedPhotos = await tx
          .delete(checklistItemPhotos)
          .where(eq(checklistItemPhotos.checklistItemId, itemId))
          .returning({ key: checklistItemPhotos.storageKey });
        removedPhotoKeys = removedPhotos.map((photo) => photo.key);
      }

      // Form defect langsung tersedia begitu point validasi dinyatakan NOT OK.
      if ((input.result || input.detail) && requiresDefect(type, result)) {
        const [findingCount] = await tx
          .select({ value: count() })
          .from(validationFindings)
          .where(eq(validationFindings.checklistItemId, itemId));
        if (!findingCount?.value) {
          await tx.insert(validationFindings).values({ checklistItemId: itemId });
        }
      }
    });
    await this.storage.remove(removedPhotoKeys);
    return checklist;
  }

  private async assertDefectAllowed(tx: Transaction, itemId: string): Promise<void> {
    const [item] = await tx
      .select({ type: checklistItems.type, result: checklistItems.result })
      .from(checklistItems)
      .where(eq(checklistItems.id, itemId));
    const { type, result } = found(item);

    if (!requiresDefect(type, result)) {
      throw new UnprocessableEntityException(
        'Defect hanya untuk point validasi dengan hasil NOT OK',
      );
    }
  }

  addFinding(userId: string, itemId: string): Promise<ChecklistDto> {
    return this.mutate(userId, this.ofItem(itemId), async (tx) => {
      await this.assertDefectAllowed(tx, itemId);

      const [existing] = await tx
        .select({ value: count() })
        .from(validationFindings)
        .where(eq(validationFindings.checklistItemId, itemId));
      if ((existing?.value ?? 0) >= MAX_FINDINGS_PER_ITEM) {
        throw new UnprocessableEntityException(`Maksimal ${MAX_FINDINGS_PER_ITEM} Defect Finding`);
      }

      await tx.insert(validationFindings).values({ checklistItemId: itemId });
    });
  }

  updateFinding(
    userId: string,
    findingId: string,
    input: UpdateFindingInput,
  ): Promise<ChecklistDto> {
    return this.mutate(userId, this.ofFinding(findingId), async (tx) => {
      if (Object.values(input).every((value) => value === undefined)) return;
      // Nama defect biasanya dari master, tetapi RQC boleh mencatat defect baru
      // yang belum ada di master.
      await tx.update(validationFindings).set(input).where(eq(validationFindings.id, findingId));
    });
  }

  async removeFinding(userId: string, findingId: string): Promise<ChecklistDto> {
    let keys: string[] = [];
    const checklist = await this.mutate(userId, this.ofFinding(findingId), async (tx) => {
      keys = await this.photoKeys(tx, [findingId]);
      await tx.delete(validationFindings).where(eq(validationFindings.id, findingId));
    });

    await this.storage.remove(keys);
    return checklist;
  }

  async addPhoto(
    userId: string,
    findingId: string,
    data: Buffer,
    kind: 'FINDING' | 'IMPROVEMENT' = 'FINDING',
  ): Promise<ChecklistDto> {
    let savedKey: string | null = null;

    try {
      return await this.mutate(userId, this.ofFinding(findingId), async (tx) => {
        const [finding] = await tx
          .select({ itemId: validationFindings.checklistItemId })
          .from(validationFindings)
          .where(eq(validationFindings.id, findingId));
        await this.assertDefectAllowed(tx, found(finding).itemId);

        const existing = await tx
          .select({ id: defectPhotos.id })
          .from(defectPhotos)
          .where(
            and(
              eq(defectPhotos.validationFindingId, findingId),
              eq(defectPhotos.kind, kind),
            ),
          );
        if (existing.length >= MAX_PHOTOS_PER_FINDING) {
          throw new UnprocessableEntityException(`Maksimal ${MAX_PHOTOS_PER_FINDING} foto`);
        }

        const image = await this.storage.saveImage(data);
        savedKey = image.key;
        await tx.insert(defectPhotos).values({
          validationFindingId: findingId,
          storageKey: image.key,
          mimeType: image.mimeType,
          sizeBytes: image.size,
          kind,
        });
      });
    } catch (error) {
      if (savedKey) await this.storage.remove([savedKey]);
      throw error;
    }
  }

  async addItemPhoto(
    userId: string,
    itemId: string,
    data: Buffer,
    kind: 'FINDING' | 'IMPROVEMENT' = 'FINDING',
  ): Promise<ChecklistDto> {
    let savedKey: string | null = null;

    try {
      return await this.mutate(userId, this.ofItem(itemId), async (tx) => {
        const [item] = await tx
          .select({ result: checklistItems.result })
          .from(checklistItems)
          .where(eq(checklistItems.id, itemId));
        if (found(item).result !== 'NOT_OK') {
          throw new UnprocessableEntityException('Foto hanya untuk point NOT OK');
        }

        const existing = await tx
          .select({ key: checklistItemPhotos.storageKey })
          .from(checklistItemPhotos)
          .where(
            and(
              eq(checklistItemPhotos.checklistItemId, itemId),
              eq(checklistItemPhotos.kind, kind),
            ),
          );
        if (existing.length >= MAX_PHOTOS_PER_ITEM) {
          throw new UnprocessableEntityException(`Maksimal ${MAX_PHOTOS_PER_ITEM} foto`);
        }

        const image = await this.storage.saveImage(data);
        savedKey = image.key;
        await tx.insert(checklistItemPhotos).values({
          checklistItemId: itemId,
          storageKey: image.key,
          mimeType: image.mimeType,
          sizeBytes: image.size,
          kind,
        });
      });
    } catch (error) {
      if (savedKey) await this.storage.remove([savedKey]);
      throw error;
    }
  }

  async removePhoto(userId: string, photoId: string): Promise<ChecklistDto> {
    let keys: string[] = [];
    const checklist = await this.mutate(userId, this.ofPhoto(photoId), async (tx) => {
      const removed = await tx
        .delete(defectPhotos)
        .where(eq(defectPhotos.id, photoId))
        .returning({ key: defectPhotos.storageKey });
      keys = removed.map((row) => row.key);
    });

    await this.storage.remove(keys);
    return checklist;
  }

  async removeItemPhoto(userId: string, photoId: string): Promise<ChecklistDto> {
    let keys: string[] = [];
    const checklist = await this.mutate(userId, this.ofItemPhoto(photoId), async (tx) => {
      const removed = await tx
        .delete(checklistItemPhotos)
        .where(eq(checklistItemPhotos.id, photoId))
        .returning({ key: checklistItemPhotos.storageKey });
      keys = removed.map((row) => row.key);
    });

    await this.storage.remove(keys);
    return checklist;
  }

  async openPhoto(userId: string, photoId: string) {
    const [itemPhoto] = await this.db
      .select({
        key: checklistItemPhotos.storageKey,
        mimeType: checklistItemPhotos.mimeType,
      })
      .from(checklistItemPhotos)
      .innerJoin(checklistItems, eq(checklistItems.id, checklistItemPhotos.checklistItemId))
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .where(
        and(eq(checklistItemPhotos.id, photoId), eq(dailyChecklists.userId, userId)),
      );
    if (itemPhoto) {
      return { stream: await this.storage.open(itemPhoto.key), mimeType: itemPhoto.mimeType };
    }

    const [photo] = await this.db
      .select({ key: defectPhotos.storageKey, mimeType: defectPhotos.mimeType })
      .from(defectPhotos)
      .innerJoin(validationFindings, eq(validationFindings.id, defectPhotos.validationFindingId))
      .innerJoin(checklistItems, eq(checklistItems.id, validationFindings.checklistItemId))
      .innerJoin(dailyCellChecks, eq(dailyCellChecks.id, checklistItems.dailyCellCheckId))
      .innerJoin(dailyChecklists, eq(dailyChecklists.id, dailyCellChecks.dailyChecklistId))
      .where(and(eq(defectPhotos.id, photoId), eq(dailyChecklists.userId, userId)));
    const { key, mimeType } = found(photo);

    return { stream: await this.storage.open(key), mimeType };
  }

  /** Mengirim satu Cell. Checklist terkirim setelah semua Cell-nya dikirim. */
  async submitCell(userId: string, cellCheckId: string): Promise<ChecklistDto> {
    let keys: string[] = [];

    const result = await this.mutate(userId, this.ofCell(cellCheckId), async (tx, owner) => {
      const [checklist] = await this.reader.load([owner.checklistId], tx);
      const cell = found(found(checklist).cells.find((c) => c.id === cellCheckId));
      const items = cell.blocks.flatMap((block) => block.items);

      const incomplete = items.filter((item) => item.issues.length > 0);
      if (items.length === 0 || incomplete.length > 0) {
        throw new UnprocessableEntityException({
          message: `Masih ${incomplete.length} point belum lengkap`,
          details: incomplete.map((item) => ({ itemId: item.id, issues: item.issues })),
        });
      }

      // Isian defect yang tidak lagi berlaku (hasil diubah dari NOT OK) dibuang.
      const stale = items
        .filter((item) => !requiresDefect(item.type, item.result))
        .flatMap((item) => item.findings.map((finding) => finding.id));
      const staleItemIds = items
        .filter((item) => item.result !== 'NOT_OK')
        .map((item) => item.id);
      keys = [
        ...(await this.photoKeys(tx, stale)),
        ...(await this.itemPhotoKeys(tx, staleItemIds)),
      ];
      await tx.delete(validationFindings).where(inArray(validationFindings.id, stale));
      if (staleItemIds.length > 0) {
        await tx
          .delete(checklistItemPhotos)
          .where(inArray(checklistItemPhotos.checklistItemId, staleItemIds));
      }

      await tx
        .update(dailyCellChecks)
        .set({ submittedAt: new Date() })
        .where(eq(dailyCellChecks.id, cellCheckId));
      await this.refreshStatus(tx, owner.checklistId);
    });

    await this.storage.remove(keys);
    return result;
  }
}
