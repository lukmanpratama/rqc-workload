'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { useLogout, useMe } from '@/features/auth/use-auth';
import { cn } from '@/lib/utils';

const MENU_GROUPS = [
  {
    label: 'Master Data',
    items: [
      { href: '/admin/po', label: 'Master PO' },
      { href: '/admin/defects', label: 'Master Defect' },
      { href: '/admin/points', label: 'Master Point SOP' },
      { href: '/admin/users', label: 'Master User' },
      { href: '/admin/md-machines', label: 'Mesin Metal Detector' },
    ],
  },
  {
    label: 'Report',
    items: [
      { href: '/admin/checklists', label: 'Data Checklist' },
      { href: '/admin/md-calibrations', label: 'MD Calibration' },
    ],
  },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const me = useMe();
  const logout = useLogout();

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-brand text-white">
        <div className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-2 md:px-6">
          <h1 className="mr-auto text-xl font-bold">Admin Dashboard</h1>
          <span className="text-sm text-white/80">{me.data?.name}</span>
          <NextLink
            href="/dashboard"
            className="rounded-lg border border-white/40 px-3 py-2 text-sm"
          >
            Dashboard View
          </NextLink>
          <Button variant="outline" disabled={logout.isPending} onClick={() => logout.mutate()}>
            Keluar
          </Button>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1600px] flex-col md:flex-row">
        <aside className="border-line bg-surface md:min-h-[calc(100dvh-4rem)] md:w-64 md:shrink-0 md:border-r">
          <nav
            aria-label="Menu admin"
            className="flex gap-6 overflow-x-auto p-4 md:block md:space-y-6"
          >
            {MENU_GROUPS.map((group) => (
              <section key={group.label} className="min-w-max">
                <h2 className="text-muted px-3 pb-2 text-xs font-bold tracking-wider uppercase">
                  {group.label}
                </h2>
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const active =
                      pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <li key={item.href}>
                        <NextLink
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'block rounded-lg px-3 py-2.5 text-sm font-semibold',
                            active
                              ? 'bg-brand/10 text-brand'
                              : 'text-ink hover:bg-canvas',
                          )}
                        >
                          {item.label}
                        </NextLink>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-6">{children}</main>
      </div>
    </div>
  );
}
