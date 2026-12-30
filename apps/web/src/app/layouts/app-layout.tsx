import { checklistMenuByType, checklistMenuForArea } from '@rqc/shared';
import { Link, NavLink, Outlet, useLocation, useMatches } from 'react-router';

import { PwaUpdatePrompt } from '@/components/feedback/pwa-update-prompt';
import { ChevronLeftIcon, ClockIcon, HomeIcon, UserIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { cn } from '@/lib/utils';

const RQC_NAV_ITEMS = [
  { to: '/', label: 'Home', Icon: HomeIcon },
  { to: '/history', label: 'History', Icon: ClockIcon },
  { to: '/profile', label: 'Profile', Icon: UserIcon },
];

const SPV_NAV_ITEMS = [
  { to: '/', label: 'Home', Icon: HomeIcon },
  { to: '/profile', label: 'Profile', Icon: UserIcon },
];

interface RouteHandle {
  title: string;
  backTo?: string;
}

const appEnv = import.meta.env.VITE_APP_ENV;

export function AppLayout() {
  const handle = useMatches().at(-1)?.handle as RouteHandle | undefined;
  const { pathname, search } = useLocation();
  const { data: user } = useMe();
  const navItems = user?.role === 'SPV' ? SPV_NAV_ITEMS : RQC_NAV_ITEMS;
  const requestedType = new URLSearchParams(search).get('type');
  const title =
    pathname === '/workload'
      ? (checklistMenuByType(requestedType)?.label ??
        checklistMenuForArea(user?.area)?.label ??
        handle?.title)
      : handle?.title;

  return (
    <>
      <header className="bg-brand pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-4 pb-3 md:pb-0">
          {handle?.backTo && (
            <Link
              to={handle.backTo}
              aria-label="Kembali"
              className="-ml-2 flex size-11 items-center justify-center rounded-lg"
            >
              <ChevronLeftIcon />
            </Link>
          )}
          <h1 className="mr-auto text-xl font-bold">{title}</h1>
          {appEnv && appEnv !== 'production' && (
            <span className="rounded border border-white/40 px-2 py-0.5 text-xs">{appEnv}</span>
          )}
        </div>
      </header>

      {/* Tab di bawah layar di semua ukuran, terjangkau ibu jari. */}
      <nav
        aria-label="Menu utama"
        className="border-line bg-surface fixed inset-x-0 bottom-0 z-10 border-t pb-[env(safe-area-inset-bottom)]"
      >
        <ul
          className={cn(
            'mx-auto grid max-w-3xl',
            navItems.length === 2 ? 'grid-cols-2' : 'grid-cols-3',
          )}
        >
          {navItems.map(({ to, label, Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-16 flex-col items-center justify-center text-xs',
                    isActive ? 'text-accent font-semibold' : 'text-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon filled={isActive} />
                    <span className="mt-0.5">{label}</span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-1 h-1 w-12 rounded-full',
                        isActive && 'bg-accent',
                      )}
                    />
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <main className="bg-canvas relative mx-auto -mt-3 max-w-3xl rounded-t-2xl px-4 pt-5 pb-28">
        <Outlet />
      </main>

      <PwaUpdatePrompt />
    </>
  );
}
