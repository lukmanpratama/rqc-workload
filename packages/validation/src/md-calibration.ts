import { z } from 'zod';

import { adminListQuerySchema, filterValues } from './admin.js';

const text = (max: number) => z.string().trim().max(max);

export const mdMachineSchema = z.object({
  serialNumber: text(100).min(1, 'Serial Number wajib diisi'),
  qrCode: text(255).default(''),
  typeMesin: text(100).default(''),
  areaCalibration: text(100).default(''),
  fileCertification: text(5_000).default(''),
  factory: text(100).default(''),
  cell: text(100).default(''),
  building: text(100).default(''),
});

export type MdMachineInput = z.infer<typeof mdMachineSchema>;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');

export const mdCalibrationAdminQuerySchema = adminListQuerySchema
  .extend({
    from: date.optional(),
    to: date.optional(),
    status: z.enum(['', 'NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED']).default(''),
    sortBy: z
      .enum(['', 'date', 'serialNumber', 'factory', 'rqc', 'status'])
      .default(''),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
    filterDate: filterValues(10),
    filterSerial: filterValues(100),
    filterFactory: filterValues(100),
    filterRqc: filterValues(100),
    filterStatus: filterValues(30),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: 'Tanggal awal harus sama atau sebelum tanggal akhir',
    path: ['to'],
  });

export type MdCalibrationAdminQuery = z.infer<typeof mdCalibrationAdminQuerySchema>;

export const mdCalibrationAdminFacetQuerySchema = z
  .object({
    q: text(100).default(''),
    from: date.optional(),
    to: date.optional(),
    status: z.enum(['', 'NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED']).default(''),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: 'Tanggal awal harus sama atau sebelum tanggal akhir',
    path: ['to'],
  });

export type MdCalibrationAdminFacetQuery = z.infer<typeof mdCalibrationAdminFacetQuerySchema>;

const calibrationResult = z.enum(['PASS', 'FAIL']);
const machineCondition = z.enum(['OK', 'NOT_OK']);
const calibrationStatus = z.enum(['NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED']);

export const mdCalibrationSlotDraftSchema = z
  .object({
    acrylic: calibrationResult.nullable().optional(),
    ferrous: calibrationResult.nullable().optional(),
    ferrousAcrylic: calibrationResult.nullable().optional(),
    nonFerrous: calibrationResult.nullable().optional(),
    conditionalMachine: machineCondition.nullable().optional(),
    remarks: text(1000).optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: 'Tidak ada perubahan',
  });

export type MdCalibrationSlotDraftInput = z.infer<typeof mdCalibrationSlotDraftSchema>;

function validateSubmittedSlot(
  value: {
    status: 'NOT_STARTED' | 'IN_PROGRESS' | 'SUBMITTED';
    acrylic: 'PASS' | 'FAIL' | null;
    ferrous: 'PASS' | 'FAIL' | null;
    ferrousAcrylic: 'PASS' | 'FAIL' | null;
    nonFerrous: 'PASS' | 'FAIL' | null;
    conditionalMachine: 'OK' | 'NOT_OK' | null;
    remarks: string;
  },
  ctx: z.RefinementCtx,
) {
  if (value.status !== 'SUBMITTED') return;
  const requiredPoints: (keyof typeof value)[] = [
    'acrylic',
    'ferrous',
    'ferrousAcrylic',
    'nonFerrous',
    'conditionalMachine',
  ];
  for (const key of requiredPoints) {
    if (value[key] === null) {
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: 'Semua 5 poin kalibrasi wajib diisi untuk status Selesai',
      });
    }
  }
  if (value.conditionalMachine === 'NOT_OK' && !value.remarks.trim()) {
    ctx.addIssue({
      code: 'custom',
      path: ['remarks'],
      message: 'Remarks wajib diisi jika Conditional Machine NOT OK',
    });
  }
}

export const mdCalibrationAdminCreateSchema = z
  .object({
    machineId: z.uuid('Mesin wajib dipilih'),
    userId: z.uuid('RQC wajib dipilih'),
    date,
    slotNumber: z.coerce.number().int().min(1).max(10),
    status: calibrationStatus.default('NOT_STARTED'),
    acrylic: calibrationResult.nullable().default(null),
    ferrous: calibrationResult.nullable().default(null),
    ferrousAcrylic: calibrationResult.nullable().default(null),
    nonFerrous: calibrationResult.nullable().default(null),
    conditionalMachine: machineCondition.nullable().default(null),
    remarks: text(1000).default(''),
  })
  .superRefine(validateSubmittedSlot);

export type MdCalibrationAdminCreateInput = z.infer<typeof mdCalibrationAdminCreateSchema>;

export const mdCalibrationAdminUpdateSchema = z
  .object({
    status: calibrationStatus,
    acrylic: calibrationResult.nullable(),
    ferrous: calibrationResult.nullable(),
    ferrousAcrylic: calibrationResult.nullable(),
    nonFerrous: calibrationResult.nullable(),
    conditionalMachine: machineCondition.nullable(),
    remarks: text(1000).default(''),
  })
  .superRefine(validateSubmittedSlot);

export type MdCalibrationAdminUpdateInput = z.infer<typeof mdCalibrationAdminUpdateSchema>;

export const mdCalibrationHistoryQuerySchema = z.object({
  from: date.optional(),
  to: date.optional(),
  status: calibrationStatus.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type MdCalibrationHistoryQuery = z.infer<typeof mdCalibrationHistoryQuerySchema>;
