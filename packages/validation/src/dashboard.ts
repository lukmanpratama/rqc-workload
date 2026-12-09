import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD');

/** Tanpa from/to, server memakai 30 hari terakhir. */
export const dashboardQuerySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  factory: z.string().trim().max(50).optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export const dashboardRowsQuerySchema = dashboardQuerySchema.extend({
  area: z.string().trim().min(1).max(100),
  process: z.string().trim().max(100).default(''),
  title: z.string().trim().min(1).max(1000),
  result: z.enum(['OK', 'NOT_OK']),
});

export type DashboardRowsQuery = z.infer<typeof dashboardRowsQuerySchema>;
