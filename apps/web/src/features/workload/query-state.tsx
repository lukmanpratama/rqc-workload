import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

/** Tampilan saat data belum tersedia: memuat atau gagal. */
export function QueryState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (!error) return <p className="text-muted">Memuat…</p>;

  return (
    <div>
      <p role="alert" className="text-fail">
        {errorMessage(error)}
      </p>
      <Button variant="outline" className="mt-3" onClick={onRetry}>
        Coba lagi
      </Button>
    </div>
  );
}
