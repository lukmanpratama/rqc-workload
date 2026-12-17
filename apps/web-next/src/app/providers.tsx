'use client';

import type { ReactNode } from 'react';

import { AppProviders } from '@/app/providers/app-providers';
import { PwaUpdatePrompt } from '../components/pwa-update-prompt';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AppProviders>
      {children}
      <PwaUpdatePrompt />
    </AppProviders>
  );
}
