import { execSync } from 'node:child_process';

/** Membuat akun uji RQC (999001). Menolak jalan bila NODE_ENV=production. */
export default function globalSetup(): void {
  execSync('pnpm --filter @rqc/api db:seed:dev', { stdio: 'inherit' });
}
