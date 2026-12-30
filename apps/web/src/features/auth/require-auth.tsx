import type { ReactNode } from 'react';
import type { UserRole } from '@rqc/shared';
import { Navigate, Outlet } from 'react-router';

import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { roleHome } from './role-home';
import { useMe } from './use-auth';

/** `role` membatasi cabang route; peran lain diarahkan ke halaman awalnya sendiri. */
export function RequireAuth({
  role,
  children,
}: {
  role?: UserRole | UserRole[];
  children?: ReactNode;
}) {
  const me = useMe();

  if (me.data) {
    const allowed = Array.isArray(role) ? role.includes(me.data.role) : !role || me.data.role === role;
    if (!allowed) return <Navigate to={roleHome(me.data.role)} replace />;
    return children ?? <Outlet />;
  }
  if (me.data === null) return <Navigate to="/login" replace />;

  return (
    <div className="mx-auto max-w-sm px-4 py-16 text-center">
      {me.error ? (
        <>
          <p role="alert" className="text-fail">
            {errorMessage(me.error)}
          </p>
          <Button variant="outline" className="mt-4" onClick={() => void me.refetch()}>
            Coba lagi
          </Button>
        </>
      ) : (
        <p className="text-muted">Memuat…</p>
      )}
    </div>
  );
}
