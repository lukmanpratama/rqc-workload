'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import { ME_KEY } from '@/features/auth/use-auth';
import { setUnauthorizedHandler } from '@/lib/api-client';

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
    });
    // Sesi habis di request mana pun: kembali ke halaman login.
    setUnauthorizedHandler(() => client.setQueryData(ME_KEY, null));
    return client;
  });

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
