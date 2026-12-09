import { type FormEvent, useState } from 'react';
import { Navigate } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { useLogin, useMe } from './use-auth';

export function LoginPage() {
  const me = useMe();
  const login = useLogin();
  const [nik, setNik] = useState('');
  const [password, setPassword] = useState('');

  if (me.data) return <Navigate to="/" replace />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate({ nik: nik.trim(), password });
  };

  return (
    <>
      <header className="bg-brand px-6 pt-14 pb-12 text-white">
        <div className="mx-auto max-w-sm">
          <h1 className="text-2xl font-bold">RQC Workload</h1>
          <p className="mt-1 text-white/80">Daily Checklist RQC</p>
        </div>
      </header>

      <main className="bg-canvas relative -mt-4 rounded-t-2xl px-6 py-8">
        <form onSubmit={submit} className="mx-auto max-w-sm space-y-4">
          <div>
            <label htmlFor="nik" className={labelClass}>
              NIK
            </label>
            <input
              id="nik"
              className={inputClass}
              inputMode="numeric"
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
            <input
              id="password"
              type="password"
              className={inputClass}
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
        </form>
      </main>
    </>
  );
}
