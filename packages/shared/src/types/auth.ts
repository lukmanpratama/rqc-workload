import type { UserRole } from '../enums/user-role.js';

export interface AuthUser {
  id: string;
  nik: string;
  name: string;
  role: UserRole;
  /** true sampai pengguna mengganti password awal atau password hasil reset. */
  mustChangePassword: boolean;
}
