import {
  type CellCheckDto,
  type ChecklistDto,
  checklistMenuForArea,
  type FactoryOption,
  formatCell,
} from '@rqc/shared';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PlusIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { CellPicker } from './cell-picker';
import { countComplete, formatDate, formatTime, itemsOf } from './format';
import { deriveModelEntries, ModelAreaPicker, sortAreas } from './model-area-picker';
import { PoPicker } from './po-picker';
import { TimeBlock } from './time-block';
import { useChecklistMutation, useRemoveCell, workloadApi } from './workload-api';

function ProductionInfo({ cell, readOnly }: { cell: CellCheckDto; readOnly: boolean }) {
  const { data: user } = useMe();
  const rawAreas = sortAreas([...new Set(cell.blocks.map((block) => block.area).filter(Boolean))]);
  const isCellArea =
    checklistMenuForArea(user?.area)?.type === 'CUT_TO_BOX' &&
    rawAreas.some(
      (area) =>
        area === 'Proses Cutting' || area === 'Proses Sewing' || area.startsWith('Area Assembling'),
    );
  const areas = isCellArea ? rawAreas : [];
  const entries = isCellArea ? deriveModelEntries(cell, areas) : [];
  const summary =
    entries.length > 0
      ? entries.map((entry) => `${entry.model} (${entry.areas.join(', ')})`).join(' · ')
      : cell.model;
  const [open, setOpen] = useState(() => !readOnly && !summary);

  return (
    <details
      className="border-line bg-surface rounded-xl border"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="min-h-11 cursor-pointer p-3">
        <span className="font-semibold">Informasi produksi</span>
        <span className="text-muted block text-sm">{summary || 'Model belum dipilih'}</span>
      </summary>
      <div className="border-line border-t p-3">
        {!isCellArea || areas.length === 0 ? (
          <PoPicker cell={cell} readOnly={readOnly} />
        ) : (
          <ModelAreaPicker cell={cell} areas={areas} readOnly={readOnly} />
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
      <Button variant="outline" className="text-fail" onClick={() => setConfirming(true)}>
        Hapus {formatCell(cell.cellNumber)}
      </Button>
    );
  }

  // Satu baris penuh di bawah daftar Cell.
  return (
    <div className="bg-fail-soft basis-full rounded-xl p-3">
      <p className="text-sm">Semua isian dan foto {formatCell(cell.cellNumber)} akan dihapus.</p>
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

/** Setiap Cell dikirim sendiri; Cell yang sudah terkirim hanya bisa dilihat. */
function CellSection({ cell }: { cell: CellCheckDto }) {
  const readOnly = cell.submittedAt !== null;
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
          onToggle={() => setOpenBlock(openBlock === block.startTime ? null : block.startTime)}
        />
      ))}
      <SubmitCellPanel cell={cell} />
    </div>
  );
}

function SubmitCellPanel({ cell }: { cell: CellCheckDto }) {
  const [confirming, setConfirming] = useState(false);
  const submit = useChecklistMutation(() => workloadApi.submitCell(cell.id));
  const items = itemsOf(cell);
  const remaining = items.length - countComplete(items);
  const name = `${cell.factoryName} · ${formatCell(cell.cellNumber)}`;

  if (cell.submittedAt) {
    return (
      <p className="bg-ok-soft text-ok rounded-xl p-3 text-sm font-semibold" role="status">
        {name} terkirim {formatTime(cell.submittedAt)}. Cell ini tidak dapat diubah lagi.
      </p>
    );
  }

  return (
    <div className="border-line bg-surface rounded-xl border p-3">
      <p className="text-sm" role="status">
        {remaining > 0
          ? `Masih ${remaining} point belum lengkap di ${name}.`
          : `Semua point di ${name} sudah lengkap.`}
      </p>
      {submit.error && (
        <p role="alert" className="text-fail mt-1 text-sm">
          {errorMessage(submit.error)}
        </p>
      )}

      {confirming && remaining === 0 ? (
        <div className="mt-3">
          <p className="text-sm font-semibold">Setelah dikirim, {name} tidak bisa diubah lagi.</p>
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
        <Button
          className="mt-3 w-full"
          disabled={remaining > 0}
          onClick={() => setConfirming(true)}
        >
          Kirim {name}
        </Button>
      )}
    </div>
  );
}

/** `factories` hanya diberikan untuk checklist hari ini, agar Cell bisa ditambah. */
export function ChecklistView({
  checklist,
  factories,
  initialCellId = null,
}: {
  checklist: ChecklistDto;
  factories?: FactoryOption[];
  initialCellId?: string | null;
}) {
  const allSent = checklist.status !== 'DRAFT';
  const sentCount = checklist.cells.filter((cell) => cell.submittedAt).length;
  const [selectedId, setSelectedId] = useState<string | null>(initialCellId);
  const [adding, setAdding] = useState(false);
  const addCells = useChecklistMutation(workloadApi.addCells);
  const selected = checklist.cells.find((cell) => cell.id === selectedId) ?? checklist.cells.at(0);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">{formatDate(checklist.date)}</p>
        {allSent ? (
          <Badge tone="ok">
            Terkirim{checklist.submittedAt && ` ${formatTime(checklist.submittedAt)}`}
          </Badge>
        ) : (
          <Badge tone="info">
            {sentCount} / {checklist.cells.length} Cell terkirim
          </Badge>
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
                {cell.submittedAt ? 'Terkirim' : `${countComplete(items)} / ${items.length} point`}
              </span>
            </button>
          );
        })}
        {factories && (
          <Button variant="soft" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <PlusIcon className="size-5" />
            Cell
          </Button>
        )}
        {selected && !selected.submittedAt && <RemoveCell key={selected.id} cell={selected} />}
      </div>

      {adding && factories && (
        <div className="border-line bg-surface mt-3 rounded-xl border p-3">
          <CellPicker
            factories={factories}
            areaLabel={checklist.cells[0]?.blocks[0]?.area || undefined}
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
          <CellSection key={selected.id} cell={selected} />
        </div>
      )}
    </div>
  );
}
