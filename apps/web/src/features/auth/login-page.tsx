import { type FormEvent, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { AuthShell } from './auth-shell';
import { PasswordInput } from './password-input';
import { roleHome } from './role-home';
import { useLogin, useMe } from './use-auth';

export function LoginPage() {
  const me = useMe();
  const login = useLogin();
  const location = useLocation();
  const [nik, setNik] = useState('');
  const [password, setPassword] = useState('');
  const passwordReset =
    new URLSearchParams(location.search).get('passwordReset') === '1' ||
    (location.state as { passwordReset?: boolean } | null)?.passwordReset;

  if (me.data) return <Navigate to={roleHome(me.data.role)} replace />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate({ nik: nik.trim(), password });
  };

  return (
    <AuthShell subtitle="Daily Checklist RQC">
      <form onSubmit={submit} className="mx-auto max-w-sm space-y-4">
        {passwordReset && (
          <p role="status" className="bg-ok-soft text-ok rounded-lg px-3 py-2 text-sm">
            Password berhasil diganti. Silakan masuk.
          </p>
        )}
        <div>
          <label htmlFor="nik" className={labelClass}>
            NIK
          </label>
          <input
            id="nik"
            className={inputClass}
            autoComplete="username"
            required
            value={nik}
            onChange={(event) => setNik(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="password" className={labelClass}>
            Password
          </label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        {login.error && (
          <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
            {errorMessage(login.error)}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={login.isPending}>
          {login.isPending ? 'Memproses…' : 'Masuk'}
        </Button>
        <Button asChild variant="outline" className="w-full">
          <Link to="/dashboard">Dashboard View</Link>
        </Button>
        <Link
          to="/reset-password"
          className="text-accent block py-2 text-center text-sm font-semibold"
        >
          Lupa password?
        </Link>
      </form>
    </AuthShell>
  );
}
