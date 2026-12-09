import { useRegisterSW } from 'virtual:pwa-register/react';

import { Button } from '@/components/ui/button';

export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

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
      <Button onClick={() => void updateServiceWorker(true)}>Muat ulang</Button>
    </div>
  );
}
