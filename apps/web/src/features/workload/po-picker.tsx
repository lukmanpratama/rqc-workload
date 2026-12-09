import { type CellCheckDto, formatCell } from '@rqc/shared';
import { useDeferredValue, useId, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { CloseIcon } from '@/components/ui/icons';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { useChecklistMutation, usePoOptions, workloadApi } from './workload-api';

const DETAILS = [
  ['article', 'Article'],
  ['model', 'Model'],
  ['destination', 'Destination'],
] as const;

/**
 * Dropdown PO dengan pencarian. Saat dibuka tanpa ketikan, daftar berisi PO untuk Cell ini.
 * Article, Model, dan Destination terisi dari master dan baru tampil setelah PO dipilih.
 */
export function PoPicker({ cell, readOnly }: { cell: CellCheckDto; readOnly: boolean }) {
  const inputId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim());
  const options = usePoOptions(cell.id, deferredQuery, open);
  const select = useChecklistMutation((poMasterId: number | null) =>
    workloadApi.updateCell(cell.id, { poMasterId }),
  );

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const choose = (poMasterId: number | null) => {
    close();
    select.mutate(poMasterId);
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <label htmlFor={inputId} className={labelClass}>
          PO
        </label>
        {readOnly ? (
          <p id={inputId} className="min-h-11 content-center">
            {cell.poNumber || '–'}
          </p>
        ) : (
          <>
            <div className="relative">
              <input
                id={inputId}
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-autocomplete="list"
                className={cn(inputClass, 'pr-11')}
                inputMode="numeric"
                autoComplete="off"
                placeholder="Cari atau pilih PO"
                disabled={select.isPending}
                value={open ? query : cell.poNumber}
                onFocus={() => setOpen(true)}
                onBlur={close}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') event.currentTarget.blur();
                }}
              />
              {cell.poNumber && !open && (
                <button
                  type="button"
                  aria-label="Hapus PO"
                  disabled={select.isPending}
                  onClick={() => choose(null)}
                  className="text-muted absolute inset-y-0 right-0 flex w-11 items-center justify-center"
                >
                  <CloseIcon className="size-5" />
                </button>
              )}
            </div>

            {open && (
              <ul
                id={listId}
                role="listbox"
                className="border-line bg-surface absolute inset-x-0 z-20 mt-1 max-h-72 divide-y overflow-y-auto rounded-lg border shadow-lg"
              >
                <li className="text-muted bg-canvas px-3 py-2 text-xs">
                  {deferredQuery
                    ? 'PO yang cocok. PO untuk Cell ini ditampilkan lebih dulu.'
                    : `PO untuk ${cell.factoryName} · ${formatCell(cell.cellNumber)}. Ketik untuk mencari PO lain.`}
                </li>
                {options.isPending && <li className="text-muted p-3 text-sm">Memuat…</li>}
                {options.error && (
                  <li role="alert" className="text-fail p-3 text-sm">
                    {errorMessage(options.error)}
                  </li>
                )}
                {options.data?.length === 0 && (
                  <li className="text-muted p-3 text-sm">PO tidak ditemukan.</li>
                )}
                {options.data?.map((po) => (
                  <li
                    key={po.id}
                    role="option"
                    aria-selected={po.poNumber === cell.poNumber && po.article === cell.article}
                    // mousedown, agar pilihan tercatat sebelum input kehilangan fokus.
                    onMouseDown={(event) => {
                      event.preventDefault();
                      choose(po.id);
                    }}
                    className="hover:bg-canvas cursor-pointer p-3"
                  >
                    <span className="block font-semibold">
                      {po.poNumber} · {po.article}
                    </span>
                    <span className="text-muted block text-xs">
                      {po.model} · {po.destination}
                      {po.cellCode && ` · ${po.cellCode}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {cell.poNumber && (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {DETAILS.map(([key, label]) => (
            <div key={key} className={key === 'destination' ? 'col-span-2' : undefined}>
              <dt className="text-muted text-xs font-medium">{label}</dt>
              <dd>{cell[key] || '–'}</dd>
            </div>
          ))}
        </dl>
      )}

      {select.error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(select.error)}
        </p>
      )}
    </div>
  );
}
