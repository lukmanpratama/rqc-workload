import { type CellCheckDto, type ChecklistDto, type FactoryOption, formatCell } from '@rqc/shared';
import { useState } from 'react';

import { SavedField } from '@/components/forms/saved-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PlusIcon } from '@/components/ui/icons';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { CellPicker } from './cell-picker';
import { countComplete, formatDate, formatTime, itemsOf } from './format';
import { TimeBlock } from './time-block';
import { useChecklistMutation, useRemoveCell, workloadApi } from './workload-api';

const PRODUCTION_FIELDS = [
  ['poNumber', 'PO'],
  ['article', 'Article'],
  ['model', 'Model'],
  ['destination', 'Destination'],
] as const;

function ProductionInfo({ cell, readOnly }: { cell: CellCheckDto; readOnly: boolean }) {
  const update = useChecklistMutation((input: Parameters<typeof workloadApi.updateCell>[1]) =>
    workloadApi.updateCell(cell.id, input),
  );
  const summary = PRODUCTION_FIELDS.map(([key]) => cell[key])
    .filter(Boolean)
    .join(' · ');

  return (
    <details className="border-line bg-surface rounded-xl border">
      <summary className="min-h-11 cursor-pointer p-3">
        <span className="font-semibold">Informasi produksi</span>
        <span className="text-muted block text-sm">{summary || 'Belum diisi'}</span>
      </summary>
      <div className="border-line grid grid-cols-2 gap-3 border-t p-3">
        {PRODUCTION_FIELDS.map(([key, label]) => (
          <SavedField
            key={key}
            label={label}
            readOnly={readOnly}
            maxLength={100}
            value={cell[key]}
            onSave={(value) => update.mutateAsync({ [key]: value })}
          />
        ))}
        {update.error && (
          <p role="alert" className="text-fail col-span-2 text-sm">
            {errorMessage(update.error)}
          </p>
        )}
      </div>
    </details>
  );
}

function RemoveCell({ cell }: { cell: CellCheckDto }) {
  const [confirming, setConfirming] = useState(false);
  const remove = useRemoveCell();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="text-fail min-h-11 text-sm font-semibold"
      >
        Hapus {formatCell(cell.cellNumber)} dari checklist
      </button>
    );
  }

  return (
    <div className="bg-fail-soft rounded-xl p-3">
      <p className="text-sm">
        Semua isian dan foto {formatCell(cell.cellNumber)} akan dihapus.
      </p>
      {remove.error && (
        <p role="alert" className="text-fail mt-1 text-sm">
          {errorMessage(remove.error)}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <Button variant="outline" onClick={() => setConfirming(false)}>
          Batal
        </Button>
        <Button
          className="bg-fail hover:bg-fail/90"
          disabled={remove.isPending}
          onClick={() => remove.mutate(cell.id)}
        >
          Hapus
        </Button>
      </div>
    </div>
  );
}

function CellSection({ cell, readOnly }: { cell: CellCheckDto; readOnly: boolean }) {
  // Buka blok pertama yang belum selesai.
  const [openBlock, setOpenBlock] = useState<string | null>(() => {
    if (readOnly) return null;
    const next = cell.blocks.find((block) => countComplete(block.items) < block.items.length);
    return next?.startTime ?? null;
  });

  return (
    <div className="space-y-3">
      <ProductionInfo cell={cell} readOnly={readOnly} />
      {cell.blocks.map((block) => (
        <TimeBlock
          key={block.startTime}
          block={block}
          readOnly={readOnly}
          open={openBlock === block.startTime}
          onToggle={() =>
            setOpenBlock(openBlock === block.startTime ? null : block.startTime)
          }
        />
      ))}
      {!readOnly && <RemoveCell cell={cell} />}
    </div>
  );
}

function SubmitPanel({ checklist }: { checklist: ChecklistDto }) {
  const [confirming, setConfirming] = useState(false);
  const submit = useChecklistMutation(() => workloadApi.submit(checklist.id));
  const items = checklist.cells.flatMap(itemsOf);
  const remaining = items.length - countComplete(items);

  return (
    <div className="border-line bg-surface mt-4 rounded-xl border p-3">
      <p className="text-sm" role="status">
        {remaining > 0
          ? `Masih ${remaining} point belum lengkap di seluruh Cell.`
          : 'Semua point sudah lengkap.'}
      </p>
      {submit.error && (
        <p role="alert" className="text-fail mt-1 text-sm">
          {errorMessage(submit.error)}
        </p>
      )}

      {confirming && remaining === 0 ? (
        <div className="mt-3">
          <p className="text-sm font-semibold">
            Setelah dikirim, checklist tidak bisa diubah lagi.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Batal
            </Button>
            <Button disabled={submit.isPending} onClick={() => submit.mutate(undefined)}>
              Ya, kirim
            </Button>
          </div>
        </div>
      ) : (
        <Button className="mt-3 w-full" disabled={remaining > 0} onClick={() => setConfirming(true)}>
          Kirim Daily Checklist
        </Button>
      )}
    </div>
  );
}

/** `factories` hanya diberikan untuk checklist hari ini, agar Cell bisa ditambah. */
export function ChecklistView({
  checklist,
  factories,
}: {
  checklist: ChecklistDto;
  factories?: FactoryOption[];
}) {
  const readOnly = checklist.status !== 'DRAFT';
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const addCells = useChecklistMutation(workloadApi.addCells);
  const selected =
    checklist.cells.find((cell) => cell.id === selectedId) ?? checklist.cells.at(0);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">{formatDate(checklist.date)}</p>
        {readOnly ? (
          <Badge tone="ok">
            Terkirim{checklist.submittedAt && ` ${formatTime(checklist.submittedAt)}`}
          </Badge>
        ) : (
          <Badge tone="info">Draft</Badge>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {checklist.cells.map((cell) => {
          const items = itemsOf(cell);
          const active = cell.id === selected?.id;
          return (
            <button
              key={cell.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedId(cell.id)}
              className={cn(
                'min-h-11 rounded-lg border px-3 py-1 text-left text-sm',
                active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface',
              )}
            >
              <span className="block font-semibold">
                {cell.factoryName} · {formatCell(cell.cellNumber)}
              </span>
              <span className={cn('block text-xs', !active && 'text-muted')}>
                {countComplete(items)} / {items.length} point
              </span>
            </button>
          );
        })}
        {!readOnly && factories && (
          <Button variant="soft" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <PlusIcon className="size-5" />
            Cell
          </Button>
        )}
      </div>

      {adding && !readOnly && factories && (
        <div className="border-line bg-surface mt-3 rounded-xl border p-3">
          <CellPicker
            factories={factories}
            submitLabel="Tambahkan ke checklist"
            pending={addCells.isPending}
            onSubmit={(cells) => addCells.mutate(cells, { onSuccess: () => setAdding(false) })}
          />
          {addCells.error && (
            <p role="alert" className="text-fail mt-2 text-sm">
              {errorMessage(addCells.error)}
            </p>
          )}
        </div>
      )}

      {selected && (
        <div className="mt-3">
          <CellSection key={selected.id} cell={selected} readOnly={readOnly} />
        </div>
      )}

      {!readOnly && <SubmitPanel checklist={checklist} />}
    </div>
  );
}
