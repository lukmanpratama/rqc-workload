import { ACTIVITY_RESULTS, CHECKLIST_STATUSES, MAX_CELL_NUMBER } from '@rqc/shared';
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter`);

export const cellSelectionSchema = z.object({
  factoryId: z.int().positive(),
  cellNumber: z.int().min(1).max(MAX_CELL_NUMBER),
});

export const addCellsSchema = z.object({
  cells: z.array(cellSelectionSchema).min(1, 'Pilih minimal satu Cell').max(20),
});

/** Pilih Model secara global; PO lama tetap diterima untuk kompatibilitas client sebelumnya. */
export const updateCellSchema = z.union([
  z.object({ model: z.string().trim().min(1).max(100).nullable() }).strict(),
  z.object({ poMasterId: z.int().positive().nullable() }).strict(),
]);

export const poSearchQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
});

/** `result` untuk point tanpa sub-point; `detail` untuk satu sub-point. */
export const updateItemSchema = z
  .object({
    result: z.enum(ACTIVITY_RESULTS).optional(),
    detail: z
      .object({ index: z.int().min(0).max(50), result: z.enum(ACTIVITY_RESULTS) })
      .optional(),
    remarks: text(1000).optional(),
  })
  .refine(
    (value) =>
      value.result !== undefined || value.detail !== undefined || value.remarks !== undefined,
    { message: 'Tidak ada perubahan' },
  )
  .refine((value) => !(value.result && value.detail), {
    message: 'Pilih hasil point atau sub-point, tidak keduanya',
  });

export const updateFindingSchema = z.object({
  defectName: text(100).optional(),
  qty: z.int('Qty harus bilangan bulat').min(1, 'Qty minimal 1').max(100_000).nullable().optional(),
});

export const historyQuerySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  status: z.enum(CHECKLIST_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CellSelection = z.infer<typeof cellSelectionSchema>;
export type AddCellsInput = z.infer<typeof addCellsSchema>;
export type UpdateCellInput = z.infer<typeof updateCellSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type UpdateFindingInput = z.infer<typeof updateFindingSchema>;
export type PoSearchQuery = z.infer<typeof poSearchQuerySchema>;
export type HistoryQuery = z.infer<typeof historyQuerySchema>;
