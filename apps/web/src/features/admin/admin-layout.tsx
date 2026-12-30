import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';

import { Button } from '@/components/ui/button';
import { CloseIcon } from '@/components/ui/icons';
import { useLogout, useMe } from '@/features/auth/use-auth';
import { cn } from '@/lib/utils';

const MENU_GROUPS = [
  {
    label: 'Master Data',
    items: [
      { to: '/admin/po', label: 'Master PO' },
      { to: '/admin/defects', label: 'Master Defect' },
      { to: '/admin/points', label: 'Master Point SOP' },
      { to: '/admin/users', label: 'Master User' },
      { to: '/admin/md-machines', label: 'Mesin Metal Detector' },
    ],
  },
  {
    label: 'Report',
    items: [
      { to: '/admin/checklists', label: 'Data Checklist' },
      { to: '/admin/findings', label: 'Edit Defect Massal' },
      { to: '/admin/md-calibrations', label: 'MD Calibration' },
    ],
  },
];

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

/** Kerangka halaman Admin: sidebar responsif di semua ukuran layar. */
export function AdminLayout() {
  const me = useMe();
  const logout = useLogout();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(true);
  const isSpv = me.data?.role === 'SPV';
  const visibleGroups = isSpv
    ? MENU_GROUPS.filter((g) => g.label === 'Report')
    : MENU_GROUPS;

  const navContent = (onNavigate?: () => void) => (
    <nav aria-label="Menu admin" className="space-y-6 p-4">
      {visibleGroups.map((group) => (
        <section key={group.label}>
          <h2 className="text-muted px-3 pb-2 text-xs font-bold tracking-wider uppercase">
            {group.label}
          </h2>
          <ul className="space-y-1">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors',
                      isActive ? 'bg-brand/10 text-brand' : 'text-ink hover:bg-canvas',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );

  return (
    <div className="bg-canvas min-h-dvh">
      <header className="bg-brand sticky top-0 z-30 text-white">
        <div className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-2 md:px-6">
          <button
            type="button"
            aria-label="Toggle menu admin"
            onClick={() => {
              if (window.matchMedia('(min-width: 768px)').matches) {
                setDesktopOpen((open) => !open);
              } else {
                setMobileOpen((open) => !open);
              }
            }}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-white/30 hover:bg-white/10"
          >
            <MenuIcon />
          </button>
          <h1 className="mr-auto text-lg font-bold sm:text-xl">
            {isSpv ? 'All Report RQC' : 'Admin Dashboard'}
          </h1>
          <span className="hidden text-sm text-white/80 sm:inline">{me.data?.name}</span>
          {isSpv && (
            <NavLink
              to="/"
              className="rounded-lg border border-white/40 px-3 py-2 text-xs font-medium sm:text-sm"
            >
              Home
            </NavLink>
          )}
          <NavLink
            to="/dashboard"
            className="rounded-lg border border-white/40 px-3 py-2 text-xs font-medium sm:text-sm"
          >
            Dashboard View
          </NavLink>
          <Button variant="outline" disabled={logout.isPending} onClick={() => logout.mutate()}>
            Keluar
          </Button>
        </div>
      </header>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi admin"
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="border-line bg-surface relative z-10 flex h-full w-64 max-w-[80vw] flex-col overflow-y-auto border-r shadow-xl">
            <div className="border-line flex items-center justify-between border-b px-4 py-3">
              <span className="text-sm font-bold">{isSpv ? 'All Report' : 'Menu Admin'}</span>
              <button
                type="button"
                aria-label="Tutup menu admin"
                onClick={() => setMobileOpen(false)}
                className="text-muted hover:text-ink inline-flex size-8 items-center justify-center rounded-lg"
              >
                <CloseIcon className="size-4" />
              </button>
            </div>
            {navContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex w-full">
        {desktopOpen && (
          <aside className="border-line bg-surface hidden min-h-[calc(100dvh-4rem)] w-60 shrink-0 border-r md:block">
            {navContent()}
          </aside>
        )}
        <main className="min-w-0 flex-1 px-4 py-6 md:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
