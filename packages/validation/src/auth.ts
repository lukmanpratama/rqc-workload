import { z } from 'zod';

export const loginSchema = z.object({
  nik: z.string().trim().min(1, 'NIK wajib diisi').max(20, 'NIK terlalu panjang'),
  password: z.string().min(1, 'Password wajib diisi').max(200, 'Password terlalu panjang'),
});

export type LoginInput = z.infer<typeof loginSchema>;
