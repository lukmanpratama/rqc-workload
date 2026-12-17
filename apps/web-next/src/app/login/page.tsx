'use client';

import { Suspense } from 'react';

import { LoginPage } from '@/features/auth/login-page';

export default function Page() {
  return (
    <Suspense fallback={<p className="p-6 text-center">Memuat…</p>}>
      <LoginPage />
    </Suspense>
  );
}
