import { Inject, Injectable } from '@nestjs/common';
import type {
  CellCheckDto,
  ChecklistDto,
  ChecklistType,
  FindingDto,
  TimeBlockDto,
} from '@rqc/shared';
import { asc, eq, inArray } from 'drizzle-orm';

import { DRIZZLE, type Database, type DbExecutor } from '../../database/database.provider.js';
import {
  cells,
  checklistItems,
  checklistItemPhotos,
  dailyCellChecks,
  dailyChecklists,
  defectPhotos,
  factories,
  validationFindings,
} from '../../database/schema/index.js';
import { itemIssues } from './item-issues.js';

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

/** Menyusun checklist lengkap. Pemeriksaan kepemilikan dilakukan oleh pemanggil. */
@Injectable()
export class ChecklistReader {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async load(ids: string[], db: DbExecutor = this.database): Promise<ChecklistDto[]> {
    if (ids.length === 0) return [];

    const checklistRows = await db
      .select()
      .from(dailyChecklists)
      .where(inArray(dailyChecklists.id, ids));

    const cellRows = await db
      .select({ check: dailyCellChecks, cell: cells, factory: factories })
      .from(dailyCellChecks)
      .innerJoin(cells, eq(cells.id, dailyCellChecks.cellId))
      .innerJoin(factories, eq(factories.id, cells.factoryId))
      .where(inArray(dailyCellChecks.dailyChecklistId, ids))
      .orderBy(asc(factories.id), asc(cells.number));

    const itemRows = await db
      .select()
      .from(checklistItems)
      .where(
        inArray(
          checklistItems.dailyCellCheckId,
          cellRows.map((row) => row.check.id),
        ),
      )
      .orderBy(asc(checklistItems.startTime), asc(checklistItems.number));

    const itemPhotoRows = await db
      .select()
      .from(checklistItemPhotos)
      .where(inArray(checklistItemPhotos.checklistItemId, itemRows.map((row) => row.id)))
      .orderBy(asc(checklistItemPhotos.createdAt), asc(checklistItemPhotos.id));

    const findingRows = await db
      .select()
      .from(validationFindings)
      .where(
        inArray(
          validationFindings.checklistItemId,
          itemRows.map((row) => row.id),
        ),
      )
      .orderBy(asc(validationFindings.createdAt), asc(validationFindings.id));

    const photoRows = await db
      .select()
      .from(defectPhotos)
      .where(
        inArray(
          defectPhotos.validationFindingId,
          findingRows.map((row) => row.id),
        ),
      )
      .orderBy(asc(defectPhotos.createdAt), asc(defectPhotos.id));

    const photos = groupBy(photoRows, (row) => row.validationFindingId);
    const itemPhotos = groupBy(itemPhotoRows, (row) => row.checklistItemId);
    const findings = groupBy(findingRows, (row) => row.checklistItemId);
    const items = groupBy(itemRows, (row) => row.dailyCellCheckId);
    const cellsByChecklist = groupBy(cellRows, (row) => row.check.dailyChecklistId);

    const toBlocks = (cellCheckId: string): TimeBlockDto[] => {
      const blocks: TimeBlockDto[] = [];

      for (const item of items.get(cellCheckId) ?? []) {
        let block = blocks.at(-1);
        if (block?.startTime !== item.startTime) {
          block = { startTime: item.startTime, endTime: item.endTime, area: item.area, items: [] };
          blocks.push(block);
        }

        const itemFindings: FindingDto[] = (findings.get(item.id) ?? []).map((finding) => {
          const all = photos.get(finding.id) ?? [];
          return {
            id: finding.id,
            defectName: finding.defectName,
            qty: finding.qty,
            improvementNotes: finding.improvementNotes,
            photos: all.filter((p) => p.kind !== 'IMPROVEMENT').map((p) => ({ id: p.id })),
            improvementPhotos: all
              .filter((p) => p.kind === 'IMPROVEMENT')
              .map((p) => ({ id: p.id })),
          };
        });

        const allItemPhotos = itemPhotos.get(item.id) ?? [];
        block.items.push({
          id: item.id,
          number: item.number,
          title: item.title,
          details: item.details,
          type: item.type,
          detailResults: item.detailResults,
          result: item.result,
          remarks: item.remarks,
          supervisor: item.supervisor,
          improvementNotes: item.improvementNotes,
          photos: allItemPhotos
            .filter((p) => p.kind !== 'IMPROVEMENT')
            .map((p) => ({ id: p.id })),
          improvementPhotos: allItemPhotos
            .filter((p) => p.kind === 'IMPROVEMENT')
            .map((p) => ({ id: p.id })),
          findings: itemFindings,
          issues: itemIssues({ ...item, findings: itemFindings }),
        });
      }

      return blocks;
    };

    return checklistRows.map((checklist) => ({
      id: checklist.id,
      date: checklist.checklistDate,
      checklistType: checklist.checklistType as ChecklistType,
      status: checklist.status,
      submittedAt: checklist.submittedAt?.toISOString() ?? null,
      cells: (cellsByChecklist.get(checklist.id) ?? []).map(
        ({ check, cell, factory }): CellCheckDto => ({
          id: check.id,
          factoryId: factory.id,
          factoryName: factory.name,
          cellNumber: cell.number,
          poNumber: check.poNumber,
          article: check.article,
          model: check.model,
          areaModels: check.areaModels ?? {},
          destination: check.destination,
          submittedAt: check.submittedAt?.toISOString() ?? null,
          blocks: toBlocks(check.id),
        }),
      ),
    }));
  }
}
