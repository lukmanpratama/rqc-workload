import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');

export const DASHBOARD_SECTIONS = [
  'CUT_TO_BOX',
  'BOTTOM_HOTPRESS',
  'BOTTOM_STOCKFIT',
  'BOTTOM_ROLLING_COMPOUND',
  'INHOUSE',
  'INCOMING_MATERIAL',
] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

/** Tanpa from/to, server memakai tanggal hari ini. */
export const dashboardQuerySchema = z.object({
  section: z.enum(DASHBOARD_SECTIONS).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  factory: z.string().trim().max(50).optional(),
  area: z.string().trim().max(100).optional(),
  /** Nomor Cell, mis. 2 untuk Cell 02. */
  cell: z.coerce.number().int().min(1).max(999).optional(),
  /** NIK RQC. */
  rqc: z.string().trim().max(30).optional(),
  /** Nama Model. */
  model: z.string().trim().max(100).optional(),
  result: z.enum(['OK', 'NOT_OK']).optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export const dashboardRowsQuerySchema = dashboardQuerySchema.extend({
  area: z.string().trim().min(1).max(100),
  process: z.string().trim().max(100).default(''),
  title: z.string().trim().min(1).max(1000),
  result: z.enum(['OK', 'NOT_OK']),
});

export type DashboardRowsQuery = z.infer<typeof dashboardRowsQuerySchema>;

export const dashboardChecklistsQuerySchema = dashboardQuerySchema.extend({
  result: z.enum(['OK', 'NOT_OK']).optional(),
  defect: z.string().trim().min(1).max(100).optional(),
});

export type DashboardChecklistsQuery = z.infer<typeof dashboardChecklistsQuerySchema>;

export const dashboardChecklistItemsQuerySchema = dashboardChecklistsQuerySchema.extend({
  area: z.string().trim().min(1).max(100),
  process: z.string().trim().max(100),
  title: z.string().trim().min(1).max(1000),
});

export type DashboardChecklistItemsQuery = z.infer<typeof dashboardChecklistItemsQuerySchema>;
