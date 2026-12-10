import type { ReactNode } from 'react';

/** Kerangka halaman sebelum login. */
export function AuthShell({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  return (
    <>
      <header className="bg-brand px-6 pt-14 pb-12 text-white">
        <div className="mx-auto max-w-sm">
          <h1 className="text-2xl font-bold">RQC Checklist</h1>
          <p className="mt-1 text-white/80">{subtitle}</p>
        </div>
      </header>

      <main className="bg-canvas relative -mt-4 rounded-t-2xl px-6 py-8">{children}</main>
    </>
  );
}
