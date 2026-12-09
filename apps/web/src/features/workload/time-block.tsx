import type { TimeBlockDto } from '@rqc/shared';
import { useId, useLayoutEffect, useRef } from 'react';

import { Badge } from '@/components/ui/badge';
import { ChevronDownIcon } from '@/components/ui/icons';
import { cn } from '@/lib/utils';

import { ChecklistItem } from './checklist-item';
import { countComplete } from './format';

function ProgressRing({ done, total }: { done: number; total: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" className="size-9 shrink-0 -rotate-90">
      <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" className="stroke-line" />
      {done > 0 && (
        <circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          strokeWidth="4"
          pathLength="100"
          strokeDasharray={`${(done / total) * 100} 100`}
          className={done === total ? 'stroke-ok' : 'stroke-accent'}
        />
      )}
    </svg>
  );
}

export function TimeBlock({
  block,
  open,
  onToggle,
  readOnly,
}: {
  block: TimeBlockDto;
  open: boolean;
  onToggle: () => void;
  readOnly: boolean;
}) {
  const panelId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const openedByUser = useRef(false);

  // Blok lain menutup bersamaan, sehingga posisi halaman bergeser. Setelah dibuka,
  // judul blok ini langsung ditaruh di atas layar agar tidak perlu menggulir mencarinya.
  useLayoutEffect(() => {
    if (open && openedByUser.current) {
      sectionRef.current?.scrollIntoView({ block: 'start' });
    }
    openedByUser.current = false;
  }, [open]);

  const total = block.items.length;
  const done = countComplete(block.items);
  const notOk = block.items.filter((item) => item.result === 'NOT_OK').length;
  const status =
    done === total
      ? ({ tone: 'ok', label: 'Completed' } as const)
      : block.items.some((item) => item.result)
        ? ({ tone: 'info', label: 'In Progress' } as const)
        : ({ tone: 'neutral', label: 'Belum dimulai' } as const);

  return (
    <section
      ref={sectionRef}
      className={cn(
        'bg-surface scroll-mt-3 rounded-xl border',
        open ? 'border-accent' : 'border-line',
      )}
    >
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            openedByUser.current = !open;
            onToggle();
          }}
          className="flex w-full items-center gap-3 p-3 text-left"
        >
          <ProgressRing done={done} total={total} />
          <span className="mr-auto min-w-0">
            <span className="block font-bold">
              {block.startTime} – {block.endTime}
            </span>
            <span className="text-muted block text-sm">{block.area}</span>
            <span className="text-muted block text-xs">
              {done} / {total} point
              {notOk > 0 && <span className="text-fail font-semibold"> · {notOk} NOT OK</span>}
            </span>
          </span>
          <Badge tone={status.tone}>{status.label}</Badge>
          <ChevronDownIcon className={cn('text-muted size-5', open && 'rotate-180')} />
        </button>
      </h3>

      {open && (
        <ul id={panelId} className="border-line divide-line divide-y border-t px-4">
          {block.items.map((item) => (
            <ChecklistItem key={item.id} item={item} area={block.area} readOnly={readOnly} />
          ))}
        </ul>
      )}
    </section>
  );
}
