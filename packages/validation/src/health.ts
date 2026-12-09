import { z } from 'zod';

/** Isi `data` dari GET /health ketika API dan database sehat. */
export const healthStatusSchema = z.object({
  status: z.literal('ok'),
  database: z.literal('up'),
  timestamp: z.iso.datetime(),
});

export type HealthStatus = z.infer<typeof healthStatusSchema>;
