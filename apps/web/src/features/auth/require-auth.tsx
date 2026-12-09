import { Navigate, Outlet, useLocation } from 'react-router';

import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { useMe } from './use-auth';

export const CHANGE_PASSWORD_PATH = '/change-password';

export function RequireAuth() {
  const me = useMe();
  const { pathname } = useLocation();

  if (me.data) {
    // API juga menolak semua route kerja; ini hanya agar pengguna tidak melihat error.
    if (me.data.mustChangePassword && pathname !== CHANGE_PASSWORD_PATH) {
      return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
    }
    return <Outlet />;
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
