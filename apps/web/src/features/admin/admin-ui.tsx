import type { ButtonHTMLAttributes } from 'react';

import { CloseIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';

/** Tombol aksi seragam di kolom Aksi semua tabel admin. */
export function AdminActionButton({
  tone = 'neutral',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'neutral' | 'primary' | 'danger';
}) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50',
        tone === 'danger'
          ? 'border-line bg-surface text-fail hover:border-fail/30 hover:bg-fail-soft'
          : tone === 'primary'
            ? 'border-line bg-surface text-accent hover:border-accent/30 hover:bg-accent-soft'
            : 'border-line bg-surface text-ink hover:bg-canvas',
        className,
      )}
    />
  );
}

/** Tombol tutup (X) di pojok kanan atas semua modal popup admin. */
export function ModalCloseButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label="Tutup modal"
      onClick={onClick}
      className={cn(
        'border-line bg-surface text-muted hover:bg-canvas hover:text-ink inline-flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
        className,
      )}
    >
      <CloseIcon className="size-4" />
    </button>
  );
}
