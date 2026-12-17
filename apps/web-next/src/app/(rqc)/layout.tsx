'use client';

import type { ReactNode } from 'react';

import { RequireAuth } from '@/features/auth/require-auth';
import { RqcLayout } from '../../components/rqc-layout';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth role="RQC">
      <RqcLayout>{children}</RqcLayout>
    </RequireAuth>
  );
}
