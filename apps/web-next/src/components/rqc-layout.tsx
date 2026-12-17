'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { ClockIcon, HomeIcon, UserIcon } from '@/components/ui/icons';

const NAV_ITEMS = [
  { href: '/', label: 'Home', Icon: HomeIcon },
  { href: '/history', label: 'History', Icon: ClockIcon },
  { href: '/profile', label: 'Profile', Icon: UserIcon },
];

const PAGE_META: Record<string, { title: string; backTo?: string }> = {
  '/': { title: 'Home' },
  '/workload': { title: 'RQC Checklist', backTo: '/' },
  '/md-calibration': { title: 'MD Calibration', backTo: '/' },
  '/history': { title: 'History' },
  '/profile': { title: 'Profile' },
};

export function RqcLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const meta = pathname.startsWith('/history/') ? { title: 'Detail Checklist', backTo: '/history' } : PAGE_META[pathname] ?? { title: 'RQC Checklist' };

  return (
    <>
      <header className="bg-brand pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-4 pb-3 md:pb-0">
          {meta.backTo && (
            <NextLink
              href={meta.backTo}
              aria-label="Kembali"
              className="-ml-2 flex size-11 items-center justify-center rounded-lg"
            >
              <span aria-hidden="true" className="text-2xl">‹</span>
            </NextLink>
          )}
          <h1 className="mr-auto text-xl font-bold">{meta.title}</h1>
          {process.env.NEXT_PUBLIC_APP_ENV &&
            process.env.NEXT_PUBLIC_APP_ENV !== 'production' && (
              <span className="rounded border border-white/40 px-2 py-0.5 text-xs">
                {process.env.NEXT_PUBLIC_APP_ENV}
              </span>
            )}
        </div>
      </header>
      <nav
        aria-label="Menu utama"
        className="border-line bg-surface fixed inset-x-0 bottom-0 z-10 border-t pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-3xl grid-cols-3">
          {NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
            return (
              <li key={href}>
                <NextLink
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center text-xs ${active ? 'text-accent font-semibold' : 'text-muted'}`}
                >
                  <Icon filled={active} />
                  <span className="mt-0.5">{label}</span>
                  <span
                    aria-hidden="true"
                    className={`mt-1 h-1 w-12 rounded-full ${active ? 'bg-accent' : ''}`}
                  />
                </NextLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <main className="bg-canvas relative mx-auto -mt-3 min-h-[calc(100dvh-4rem)] max-w-3xl rounded-t-2xl px-4 pt-5 pb-28">
        {children}
      </main>
    </>
  );
}
