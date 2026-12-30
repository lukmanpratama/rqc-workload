import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { useLogout, useMe } from './use-auth';

export function ProfilePage() {
  const { data: user } = useMe();
  const logout = useLogout();

  if (!user) return null;

  const rows = [
    ['Nama', user.name],
    ['NIK', user.nik],
    ['Role', user.role],
    ['Building', user.building || '–'],
    ['Area', user.area || '–'],
  ];

  return (
    <section>
      <dl className="border-line bg-surface divide-line divide-y rounded-xl border">
        {rows.map(([label, value]) => (
          <div key={label} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2">
            <dt className="text-muted text-sm">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {logout.error && (
        <p role="alert" className="text-fail mt-3 text-sm">
          {errorMessage(logout.error)}
        </p>
      )}

      <Button asChild variant="outline" className="mt-4 w-full">
        <Link to="/dashboard">Dashboard View</Link>
      </Button>

      <Button
        variant="outline"
        className="text-fail mt-3 w-full"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        Logout
      </Button>
    </section>
  );
}
