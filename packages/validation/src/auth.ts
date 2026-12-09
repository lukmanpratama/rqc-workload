import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 200;

export const loginSchema = z.object({
  nik: z.string().trim().min(1, 'NIK wajib diisi').max(20, 'NIK terlalu panjang'),
  password: z.string().min(1, 'Password wajib diisi').max(PASSWORD_MAX_LENGTH, 'Password terlalu panjang'),
});

export type LoginInput = z.infer<typeof loginSchema>;

/** Larangan "sama dengan NIK" diperiksa di API karena butuh NIK pengguna. */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Password saat ini wajib diisi')
      .max(PASSWORD_MAX_LENGTH, 'Password terlalu panjang'),
    newPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Password baru minimal ${PASSWORD_MIN_LENGTH} karakter`)
      .max(PASSWORD_MAX_LENGTH, 'Password baru terlalu panjang')
      .refine((value) => value.trim().length === value.length, {
        error: 'Password baru tidak boleh diawali atau diakhiri spasi',
      }),
  })
  .refine((input) => input.newPassword !== input.currentPassword, {
    path: ['newPassword'],
    error: 'Password baru harus berbeda dari password saat ini',
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
