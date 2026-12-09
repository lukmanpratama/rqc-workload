import { changePasswordSchema, PASSWORD_MIN_LENGTH } from '@rqc/validation';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { useChangePassword, useLogout, useMe } from './use-auth';

const FIELDS = [
  { id: 'currentPassword', label: 'Password saat ini', autoComplete: 'current-password' },
  { id: 'newPassword', label: 'Password baru', autoComplete: 'new-password' },
  { id: 'confirmPassword', label: 'Ulangi password baru', autoComplete: 'new-password' },
] as const;

type FieldId = (typeof FIELDS)[number]['id'];

export function ChangePasswordPage() {
  const { data: user } = useMe();
  const change = useChangePassword();
  const logout = useLogout();
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<FieldId, string>>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [localError, setLocalError] = useState<string | null>(null);

  if (!user) return null;
  const forced = user.mustChangePassword;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    change.reset();

    if (values.newPassword !== values.confirmPassword) {
      setLocalError('Ulangan password baru tidak sama');
      return;
    }
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      setLocalError(parsed.error.issues[0]?.message ?? 'Isian belum benar');
      return;
    }

    setLocalError(null);
    change.mutate(parsed.data, { onSuccess: () => navigate('/', { replace: true }) });
  };

  const error = localError ?? (change.error ? errorMessage(change.error) : null);

  return (
    <>
      <header className="bg-brand px-6 pt-14 pb-12 text-white">
        <div className="mx-auto max-w-sm">
          <h1 className="text-2xl font-bold">Ganti Password</h1>
          <p className="mt-1 text-white/80">
            {user.name} · NIK {user.nik}
          </p>
        </div>
      </header>

      <main className="bg-canvas relative -mt-4 rounded-t-2xl px-6 py-8">
        <form onSubmit={submit} className="mx-auto max-w-sm space-y-4" noValidate>
          {forced && (
            <p className="bg-accent-soft text-accent rounded-lg px-3 py-2 text-sm">
              Password Anda masih password awal. Buat password baru yang hanya Anda ketahui
              sebelum mengisi checklist.
            </p>
          )}

          {/* Untuk pengelola password di browser. */}
          <input type="text" autoComplete="username" value={user.nik} readOnly hidden />

          {FIELDS.map((field) => (
            <div key={field.id}>
              <label htmlFor={field.id} className={labelClass}>
                {field.label}
              </label>
              <input
                id={field.id}
                type="password"
                className={inputClass}
                autoComplete={field.autoComplete}
                required
                value={values[field.id]}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.id]: event.target.value }))
                }
              />
            </div>
          ))}

          <p className="text-muted text-sm">
            Minimal {PASSWORD_MIN_LENGTH} karakter, berbeda dari password saat ini dan dari NIK.
          </p>

          {error && (
            <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={change.isPending}>
            {change.isPending ? 'Menyimpan…' : 'Simpan password'}
          </Button>

          {forced ? (
            <Button
              variant="outline"
              className="w-full"
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
            >
              Keluar
            </Button>
          ) : (
            <Button asChild variant="outline" className="w-full">
              <Link to="/profile">Batal</Link>
            </Button>
          )}
        </form>
      </main>
    </>
  );
}
