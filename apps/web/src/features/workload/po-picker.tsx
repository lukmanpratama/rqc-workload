import type { CellCheckDto } from '@rqc/shared';
import { useDeferredValue, useId, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { CloseIcon } from '@/components/ui/icons';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { useChecklistMutation, useModelOptions, workloadApi } from './workload-api';

/**
 * Dropdown Model dengan pencarian. Pilihan mencakup semua Model tanpa filter Factory atau Cell.
 */
export function PoPicker({ cell, readOnly }: { cell: CellCheckDto; readOnly: boolean }) {
  const inputId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim());
  const options = useModelOptions(cell.id, deferredQuery, open);
  const select = useChecklistMutation((model: string | null) =>
    workloadApi.updateCell(cell.id, { model }),
  );

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const choose = (model: string | null) => {
    close();
    select.mutate(model);
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <label htmlFor={inputId} className={labelClass}>
          Model
        </label>
        {readOnly ? (
          <p id={inputId} className="min-h-11 content-center">
            {cell.model || '–'}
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
                autoComplete="off"
                placeholder="Cari atau pilih Model"
                disabled={select.isPending}
                value={open ? query : cell.model}
                onFocus={() => setOpen(true)}
                onBlur={close}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') event.currentTarget.blur();
                }}
              />
              {cell.model && !open && (
                <button
                  type="button"
                  aria-label="Hapus Model"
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
                    ? 'Model yang cocok.'
                    : 'Pilih Model, atau ketik untuk mencari.'}
                </li>
                {options.isPending && <li className="text-muted p-3 text-sm">Memuat…</li>}
                {options.error && (
                  <li role="alert" className="text-fail p-3 text-sm">
                    {errorMessage(options.error)}
                  </li>
                )}
                {options.data?.length === 0 && (
                  <li className="text-muted p-3 text-sm">Model tidak ditemukan.</li>
                )}
                {options.data?.map((option) => (
                  <li
                    key={option.model}
                    role="option"
                    aria-selected={option.model === cell.model}
                    // mousedown, agar pilihan tercatat sebelum input kehilangan fokus.
                    onMouseDown={(event) => {
                      event.preventDefault();
                      choose(option.model);
                    }}
                    className="hover:bg-canvas cursor-pointer p-3"
                  >
                    <span className="block font-semibold">{option.model}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {select.error && (
        <p role="alert" className="text-fail text-sm">
          {errorMessage(select.error)}
        </p>
      )}
    </div>
  );
}
