'use client';

import type { ReactNode } from 'react';

import { RequireAuth } from '@/features/auth/require-auth';
import { AdminLayout } from '../../../components/admin-layout';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth role="ADMIN">
      <AdminLayout>{children}</AdminLayout>
    </RequireAuth>
  );
}
