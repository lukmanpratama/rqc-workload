import type { CellCheckDto } from '@rqc/shared';
import { useDeferredValue, useId, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { CloseIcon } from '@/components/ui/icons';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { useChecklistMutation, useModelOptions, workloadApi } from './workload-api';

function parseModels(value: string): string[] {
  return value
    ? [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
    : [];
}

/**
 * Dropdown Model dengan pencarian yang mendukung pemilihan lebih dari 1 Model.
 * Pilihan mencakup semua Model tanpa filter Factory atau Cell.
 * Bila `area` diisi, pilihan disimpan khusus untuk Area tersebut.
 */
export function PoPicker({
  cell,
  area,
  readOnly,
}: {
  cell: CellCheckDto;
  area?: string;
  readOnly: boolean;
}) {
  const inputId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim());
  const options = useModelOptions(cell.id, deferredQuery, open);
  const select = useChecklistMutation((models: string[]) =>
    workloadApi.updateCell(cell.id, area ? { area, models } : { models }),
  );
  const rawModels = area ? (cell.areaModels?.[area] ?? '') : cell.model;
  const selectedModels = parseModels(rawModels);
  const selectedSet = new Set(selectedModels);
  const labelText = area ? `Model · ${area}` : 'Model';

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const toggle = (model: string) => {
    const next = selectedSet.has(model)
      ? selectedModels.filter((item) => item !== model)
      : [...selectedModels, model];
    select.mutate(next);
  };

  const remove = (model: string) => {
    select.mutate(selectedModels.filter((item) => item !== model));
  };

  const clearAll = () => {
    close();
    select.mutate([]);
  };

  return (
    <div className="space-y-3">
      <div className="relative space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className={labelClass}>
            {labelText}
          </label>
          {!readOnly && selectedModels.length > 0 && (
            <button
              type="button"
              disabled={select.isPending}
              onClick={clearAll}
              className="text-muted hover:text-fail text-xs font-semibold disabled:opacity-50"
            >
              Hapus semua ({selectedModels.length})
            </button>
          )}
        </div>

        {selectedModels.length > 0 ? (
          <ul aria-label="Model terpilih" className="flex flex-wrap gap-1.5">
            {selectedModels.map((model) => (
              <li
                key={model}
                className="bg-accent-soft text-accent inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
              >
                <span>{model}</span>
                {!readOnly && (
                  <button
                    type="button"
                    aria-label={`Hapus Model ${model}`}
                    disabled={select.isPending}
                    onClick={() => remove(model)}
                    className="hover:text-fail -mr-1 inline-flex size-4 items-center justify-center rounded-full disabled:opacity-50"
                  >
                    <CloseIcon className="size-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : readOnly ? (
          <p id={inputId} className="min-h-11 content-center">
            –
          </p>
        ) : null}

        {!readOnly && (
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
                placeholder={
                  selectedModels.length > 0
                    ? 'Tambah atau cari Model lain'
                    : 'Cari atau pilih Model'
                }
                disabled={select.isPending}
                value={query}
                onFocus={() => setOpen(true)}
                onBlur={close}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') event.currentTarget.blur();
                }}
              />
              {open && (
                <button
                  type="button"
                  aria-label="Tutup daftar Model"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    close();
                  }}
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
                aria-multiselectable="true"
                className="border-line bg-surface absolute inset-x-0 z-20 mt-1 max-h-72 divide-y overflow-y-auto rounded-lg border shadow-lg"
              >
                <li className="text-muted bg-canvas px-3 py-2 text-xs">
                  {deferredQuery
                    ? 'Klik Model untuk menambah atau membatalkan pilihan.'
                    : 'Pilih satu atau lebih Model, atau ketik untuk mencari.'}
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
                {options.data?.map((option) => {
                  const isSelected = selectedSet.has(option.model);
                  return (
                    <li
                      key={option.model}
                      role="option"
                      aria-selected={isSelected}
                      // mousedown, agar pilihan tercatat sebelum input kehilangan fokus.
                      onMouseDown={(event) => {
                        event.preventDefault();
                        toggle(option.model);
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 p-3',
                        isSelected ? 'bg-accent-soft text-accent' : 'hover:bg-canvas',
                      )}
                    >
                      <span className="font-semibold">{option.model}</span>
                      {isSelected && <span className="text-xs font-bold">Dipilih</span>}
                    </li>
                  );
                })}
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
