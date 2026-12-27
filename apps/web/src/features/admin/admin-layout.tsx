import { NavLink, Outlet } from 'react-router';

import { Button } from '@/components/ui/button';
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

/** Kerangka halaman Admin: lebar, berbasis tabel, dipakai di komputer. */
export function AdminLayout() {
  const me = useMe();
  const logout = useLogout();

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="bg-brand text-white">
        <div className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-2 md:px-6">
          <h1 className="mr-auto text-xl font-bold">Admin Dashboard</h1>
          <span className="text-sm text-white/80">{me.data?.name}</span>
          <NavLink to="/dashboard" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
            Dashboard View
          </NavLink>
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
                  {group.items.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end
                        className={({ isActive }) =>
                          cn(
                            'block rounded-lg px-3 py-2.5 text-sm font-semibold',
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
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
