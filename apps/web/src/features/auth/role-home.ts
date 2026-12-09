import type { UserRole } from '@rqc/shared';

/** Halaman awal setiap peran setelah masuk. */
export function roleHome(role: UserRole): string {
  if (role === 'ADMIN') return '/admin';
  if (role === 'SPV') return '/dashboard';
  return '/';
}
