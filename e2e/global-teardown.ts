import { execSync } from 'node:child_process';

/** Menghapus akun uji beserta seluruh checklist miliknya. */
export default function globalTeardown(): void {
  execSync('pnpm --filter @rqc/api db:seed:dev -- --remove', { stdio: 'inherit' });
}
