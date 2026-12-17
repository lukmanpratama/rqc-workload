'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

export function PwaUpdatePrompt() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [needRefresh, setNeedRefresh] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let activeWorker: ServiceWorker | null = null;
    const onControllerChange = () => window.location.reload();

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    void navigator.serviceWorker
      .register('/sw.js')
      .then((nextRegistration) => {
        setRegistration(nextRegistration);
        if (nextRegistration.waiting) setNeedRefresh(true);

        nextRegistration.addEventListener('updatefound', () => {
          activeWorker = nextRegistration.installing;
          activeWorker?.addEventListener('statechange', () => {
            if (activeWorker?.state === 'installed' && navigator.serviceWorker.controller) {
              setNeedRefresh(true);
            }
          });
        });
      })
      .catch((error: unknown) => {
        console.error('Gagal mendaftarkan service worker.', error);
      });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="border-line bg-surface fixed inset-x-3 bottom-20 z-20 mx-auto flex max-w-md flex-wrap items-center gap-2 rounded-md border p-3 shadow-md md:bottom-4"
    >
      <p className="mr-auto text-sm">Versi baru tersedia.</p>
      <Button variant="outline" onClick={() => setNeedRefresh(false)}>
        Nanti
      </Button>
      <Button
        onClick={() => {
          registration?.waiting?.postMessage('SKIP_WAITING');
          setNeedRefresh(false);
        }}
      >
        Muat ulang
      </Button>
    </div>
  );
}
