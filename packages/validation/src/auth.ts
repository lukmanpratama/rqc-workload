import { z } from 'zod';

export const loginSchema = z.object({
  nik: z.string().trim().min(1, 'NIK wajib diisi').max(20, 'NIK terlalu panjang'),
  password: z.string().min(1, 'Password wajib diisi').max(200, 'Password terlalu panjang'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const resetPasswordSchema = z.object({
  nik: loginSchema.shape.nik,
  name: z.string().trim().min(1, 'Nama wajib diisi').max(200, 'Nama terlalu panjang'),
  password: z.string().min(8, 'Password baru minimal 8 karakter').max(200, 'Password terlalu panjang'),
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
