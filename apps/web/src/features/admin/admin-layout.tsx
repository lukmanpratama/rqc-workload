import { NavLink, Outlet } from 'react-router';

import { Button } from '@/components/ui/button';
import { useLogout, useMe } from '@/features/auth/use-auth';
import { cn } from '@/lib/utils';

const TABS = [
  { to: '/admin/checklists', label: 'Data Checklist' },
  { to: '/admin/po', label: 'Master PO' },
  { to: '/admin/defects', label: 'Master Defect' },
  { to: '/admin/points', label: 'Master Point SOP' },
  { to: '/admin/users', label: 'Master User' },
];

/** Kerangka halaman Admin: lebar, berbasis tabel, dipakai di komputer. */
export function AdminLayout() {
  const me = useMe();
  const logout = useLogout();

  return (
    <>
      <header className="bg-brand text-white">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-3 px-4 py-2">
          <h1 className="mr-auto text-xl font-bold">Admin Dashboard</h1>
          <span className="text-sm text-white/80">{me.data?.name}</span>
          <NavLink to="/dashboard" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
            Dashboard View
          </NavLink>
          <Button variant="outline" disabled={logout.isPending} onClick={() => logout.mutate()}>
            Keluar
          </Button>
        </div>
        <nav aria-label="Menu admin" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4">
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                cn(
                  'rounded-t-lg px-4 py-3 text-sm font-semibold whitespace-nowrap',
                  isActive ? 'bg-canvas text-ink' : 'text-white/80 hover:text-white',
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="bg-canvas mx-auto min-h-dvh max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </>
  );
}
