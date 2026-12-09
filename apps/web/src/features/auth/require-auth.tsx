import { Navigate, Outlet } from 'react-router';

import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { useMe } from './use-auth';

export function RequireAuth() {
  const me = useMe();

  if (me.data) return <Outlet />;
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
