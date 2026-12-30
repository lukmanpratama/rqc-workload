import { ACTIVITY_RESULTS, ACTIVITY_TYPES, USER_ROLES } from '@rqc/shared';
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter`);
const required = (max: number, label: string) =>
  text(max).min(1, `${label} wajib diisi`);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Format jam HH:MM');
export const filterValues = (max: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined) return [];
      if (Array.isArray(value)) return value;
      if (typeof value !== 'string') return value;
      try {
        const parsed: unknown = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return [value];
      }
      return [value];
    },
    z.array(text(max)),
  );

export const adminListQuerySchema = z.object({
  q: text(100).default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  sortBy: z
    .enum([
      '',
      'nik',
      'name',
      'role',
      'building',
      'isActive',
      'poNumber',
      'article',
      'model',
      'destination',
      'cellCode',
      'factoryCode',
      'area',
      'description',
      'startTime',
      'endTime',
      'number',
      'process',
      'title',
      'type',
    ])
    .default(''),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});
export type AdminListQuery = z.infer<typeof adminListQuerySchema>;

const userFields = {
  nik: required(20, 'NIK'),
  name: required(200, 'Nama'),
  role: z.enum(USER_ROLES),
  building: text(100).default(''),
  area: text(100).default(''),
  isActive: z.boolean(),
};

export const userCreateSchema = z.object({
  ...userFields,
  password: z.string().min(8, 'Password minimal 8 karakter').max(200, 'Password terlalu panjang'),
});
export type UserCreateInput = z.infer<typeof userCreateSchema>;

export const userUpdateSchema = z.object({
  ...userFields,
  password: z
    .string()
    .min(8, 'Password minimal 8 karakter')
    .max(200, 'Password terlalu panjang')
    .optional(),
});
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

export const poMasterSchema = z.object({
  poNumber: required(30, 'PO'),
  article: required(30, 'Article'),
  model: required(100, 'Model'),
  destination: text(100).default(''),
  factoryCode: text(10).default(''),
  cellCode: text(20).default(''),
});
export type PoMasterInput = z.infer<typeof poMasterSchema>;

export const poListQuerySchema = adminListQuerySchema.extend({
  filterPo: filterValues(30),
  filterArticle: filterValues(30),
  filterModel: filterValues(100),
  filterDestination: filterValues(100),
  filterCell: filterValues(20),
  filterFactory: filterValues(10),
});
export type PoListQuery = z.infer<typeof poListQuerySchema>;

export const poFacetQuerySchema = z.object({
  q: text(100).default(''),
  field: z.enum(['poNumber', 'article', 'model', 'destination', 'cellCode', 'factoryCode']),
});
export type PoFacetQuery = z.infer<typeof poFacetQuerySchema>;

export const defectMasterSchema = z.object({
  area: required(50, 'Area'),
  name: required(100, 'Defect Name'),
  description: text(1000).default(''),
});
export type DefectMasterInput = z.infer<typeof defectMasterSchema>;

export const importQuerySchema = z.object({
  mode: z.enum(['append', 'replace']).default('append'),
});
export type ImportQuery = z.infer<typeof importQuerySchema>;

export const pointSchema = z.object({
  area: required(100, 'Area'),
  process: text(100).default(''),
  title: required(1000, 'Point SOP'),
  type: z.enum(ACTIVITY_TYPES),
  startTime: clock,
  endTime: clock,
  number: z.coerce.number().int().min(1).max(99),
  isActive: z.boolean().default(true),
});
export type PointInput = z.infer<typeof pointSchema>;

export const adminChecklistQuerySchema = adminListQuerySchema.extend({
  from: isoDate.optional(),
  to: isoDate.optional(),
  factory: text(50).default(''),
  status: z.enum(['all', 'sent', 'draft']).default('all'),
  filterDate: filterValues(10),
  filterFactory: filterValues(50),
  filterCell: filterValues(10),
  filterNik: filterValues(30),
  filterRqc: filterValues(100),
  filterPo: filterValues(100),
  filterModel: filterValues(200),
  filterOk: filterValues(10),
  filterNotOk: filterValues(10),
  filterNa: filterValues(10),
  filterPending: filterValues(10),
  filterStatus: filterValues(20),
  sortBy: z
    .enum([
      'date',
      'factory',
      'cell',
      'nik',
      'rqc',
      'po',
      'model',
      'ok',
      'notOk',
      'na',
      'pending',
      'status',
    ])
    .default('date'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
export type AdminChecklistQuery = z.infer<typeof adminChecklistQuerySchema>;

export const adminChecklistFacetQuerySchema = adminChecklistQuerySchema.extend({
  field: z.enum([
    'date',
    'factory',
    'cell',
    'nik',
    'rqc',
    'po',
    'model',
    'ok',
    'notOk',
    'na',
    'pending',
    'status',
  ]),
});
export type AdminChecklistFacetQuery = z.infer<typeof adminChecklistFacetQuerySchema>;

export const adminExportQuerySchema = adminChecklistQuerySchema.pick({
  from: true,
  to: true,
  factory: true,
  status: true,
  q: true,
});

export const adminItemSchema = z
  .object({
    result: z.enum(ACTIVITY_RESULTS).nullable().optional(),
    remarks: text(1000).optional(),
    supervisor: text(150).optional(),
    improvementNotes: text(1000).optional(),
  })
  .refine(
    (value) =>
      value.result !== undefined ||
      value.remarks !== undefined ||
      value.supervisor !== undefined ||
      value.improvementNotes !== undefined,
    {
      message: 'Tidak ada perubahan',
    },
  );
export type AdminItemInput = z.infer<typeof adminItemSchema>;

export const adminCellSchema = z
  .object({
    poMasterId: z.int().positive().nullable().optional(),
    factoryName: text(50).optional(),
    cellNumber: z.coerce.number().int().min(1).max(99).optional(),
    model: text(200).optional(),
    /** true membuka kembali Cell yang sudah dikirim agar RQC dapat memperbaikinya. */
    reopen: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.poMasterId !== undefined ||
      value.factoryName !== undefined ||
      value.cellNumber !== undefined ||
      value.model !== undefined ||
      value.reopen !== undefined,
    {
      message: 'Tidak ada perubahan',
    },
  );
export type AdminCellInput = z.infer<typeof adminCellSchema>;

export const mdCalibrationSessionSchema = z.object({
  machineId: z.uuid(),
});
export type MdCalibrationSessionInput = z.infer<typeof mdCalibrationSessionSchema>;

export const mdCalibrationSlotSchema = z
  .object({
    acrylic: z.enum(['PASS', 'FAIL']),
    ferrous: z.enum(['PASS', 'FAIL']),
    ferrousAcrylic: z.enum(['PASS', 'FAIL']),
    nonFerrous: z.enum(['PASS', 'FAIL']),
    conditionalMachine: z.enum(['OK', 'NOT_OK']),
    remarks: text(1000).default(''),
  })
  .refine(
    (value) =>
      value.conditionalMachine !== 'NOT_OK' || value.remarks.trim().length > 0,
    { message: 'Remarks wajib diisi jika Conditional Machine NOT OK', path: ['remarks'] },
  );
export type MdCalibrationSlotInput = z.infer<typeof mdCalibrationSlotSchema>;

export const adminFindingsQuerySchema = z.object({
  q: text(100).default(''),
  from: isoDate.optional(),
  to: isoDate.optional(),
  factory: text(50).optional(),
  defect: text(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  sortBy: z
    .enum(['', 'date', 'factory', 'rqc', 'area', 'defectName', 'qty'])
    .default(''),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
  filterDate: filterValues(10),
  filterFactory: filterValues(50),
  filterRqc: filterValues(100),
  filterArea: filterValues(50),
  filterDefect: filterValues(100),
  filterQty: filterValues(10),
});
export type AdminFindingsQuery = z.infer<typeof adminFindingsQuerySchema>;

export const adminFindingsFacetQuerySchema = adminFindingsQuerySchema.omit({
  page: true,
  limit: true,
  sortBy: true,
  sortOrder: true,
});
export type AdminFindingsFacetQuery = z.infer<typeof adminFindingsFacetQuerySchema>;

export const adminBulkFindingsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
  defectName: text(100).min(1).optional(),
  qty: z.coerce.number().int().min(0).max(9999).nullable().optional(),
  improvementNotes: text(1000).optional(),
});
export type AdminBulkFindingsInput = z.infer<typeof adminBulkFindingsSchema>;
