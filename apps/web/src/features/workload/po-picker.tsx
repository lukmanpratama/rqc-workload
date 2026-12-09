import { type CellCheckDto, formatCell } from '@rqc/shared';
import { useDeferredValue, useId, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { useChecklistMutation, usePoOptions, workloadApi } from './workload-api';

const DETAILS = [
  ['article', 'Article'],
  ['model', 'Model'],
  ['destination', 'Destination'],
] as const;

/** PO dipilih dari master; Article, Model, dan Destination terisi otomatis. */
export function PoPicker({ cell, readOnly }: { cell: CellCheckDto; readOnly: boolean }) {
  const inputId = useId();
  const listId = useId();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim());
  const options = usePoOptions(cell.id, deferredQuery, searching);
  const select = useChecklistMutation((poMasterId: number | null) =>
    workloadApi.updateCell(cell.id, { poMasterId }),
  );

  const choose = (poMasterId: number | null) =>
    select.mutate(poMasterId, {
      onSuccess: () => {
        setSearching(false);
        setQuery('');
      },
    });

  return (
    <div className="space-y-3">
      {searching ? (
        <div>
          <label htmlFor={inputId} className={labelClass}>
            Cari nomor PO
          </label>
          <input
            id={inputId}
            className={inputClass}
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            placeholder="Ketik awal nomor PO"
            aria-controls={listId}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <p className="text-muted mt-1 text-xs">
            {deferredQuery
              ? 'PO yang cocok. PO untuk Cell ini ditampilkan lebih dulu.'
              : `PO untuk ${cell.factoryName} · ${formatCell(cell.cellNumber)}.`}
          </p>

          <ul id={listId} className="border-line mt-2 max-h-72 divide-y overflow-y-auto rounded-lg border">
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
              <li key={po.id}>
                <button
                  type="button"
                  disabled={select.isPending}
                  onClick={() => choose(po.id)}
                  className="hover:bg-canvas w-full p-3 text-left"
                >
                  <span className="block font-semibold">
                    {po.poNumber} · {po.article}
                  </span>
                  <span className="text-muted block text-xs">
                    {po.model} · {po.destination}
                    {po.cellCode && ` · ${po.cellCode}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <Button variant="outline" className="mt-2 w-full" onClick={() => setSearching(false)}>
            Batal
          </Button>
        </div>
      ) : (
        <>
          <div>
            <p className={labelClass}>PO</p>
            <div className="flex items-center gap-2">
              <p className={cn('min-h-11 flex-1 content-center', !cell.poNumber && 'text-muted')}>
                {cell.poNumber || 'Belum dipilih'}
              </p>
              {!readOnly && (
                <Button variant="soft" onClick={() => setSearching(true)}>
                  {cell.poNumber ? 'Ganti' : 'Pilih PO'}
                </Button>
              )}
              {!readOnly && cell.poNumber && (
                <Button variant="outline" disabled={select.isPending} onClick={() => choose(null)}>
                  Kosongkan
                </Button>
              )}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {DETAILS.map(([key, label]) => (
              <div key={key} className={key === 'destination' ? 'col-span-2' : undefined}>
                <dt className="text-muted text-xs font-medium">{label}</dt>
                <dd>{cell[key] || '–'}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      {select.error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(select.error)}
        </p>
      )}
    </div>
  );
}
