import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { AuthShell } from './auth-shell';
import { PasswordInput } from './password-input';
import { useResetPassword } from './use-auth';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const reset = useResetPassword();
  const [nik, setNik] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (confirm !== password) return;
    reset.mutate(
      { nik: nik.trim(), name: name.trim(), password },
      { onSuccess: () => navigate('/login', { replace: true, state: { passwordReset: true } }) },
    );
  };

  return (
    <AuthShell subtitle="Reset password">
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
          <label htmlFor="name" className={labelClass}>
            Nama lengkap (sesuai data karyawan)
          </label>
          <input
            id="name"
            className={inputClass}
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="new-password" className={labelClass}>
            Password baru (minimal 8 karakter)
          </label>
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className={labelClass}>
            Ulangi password baru
          </label>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
          {mismatch && <p className="text-fail mt-1 text-sm">Password tidak sama</p>}
        </div>

        {reset.error && (
          <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
            {errorMessage(reset.error)}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={reset.isPending || mismatch}>
          {reset.isPending ? 'Memproses…' : 'Ganti password'}
        </Button>
        <Link to="/login" className="text-accent block py-2 text-center text-sm font-semibold">
          Kembali ke halaman masuk
        </Link>
      </form>
    </AuthShell>
  );
}
