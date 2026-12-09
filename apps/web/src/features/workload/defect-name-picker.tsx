import { defectAreaOf } from '@rqc/shared';
import { useId, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { CloseIcon, PlusIcon } from '@/components/ui/icons';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { useDefectOptions } from './workload-api';

const MAX_NAME = 100;

/**
 * Dropdown defect dengan pencarian. Setiap nama (bahasa Inggris) disertai deskripsi
 * bahasa Indonesia dari master. Defect yang belum ada di master bisa ditambahkan
 * langsung dari kata yang diketik.
 */
export function DefectNamePicker({
  area,
  value,
  readOnly,
  disabled,
  onChange,
}: {
  area: string;
  value: string;
  readOnly: boolean;
  disabled: boolean;
  onChange: (name: string) => void;
}) {
  const inputId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const defects = useDefectOptions();
  const defectArea = defectAreaOf(area);

  const options = (defects.data ?? []).filter(
    (defect) => !defectArea || defect.area === defectArea,
  );
  const selected = options.find((defect) => defect.name === value);
  const term = query.trim();
  const lower = term.toLowerCase();
  const matches = term
    ? options.filter(
        (defect) =>
          defect.name.toLowerCase().includes(lower) ||
          defect.description.toLowerCase().includes(lower),
      )
    : options;
  const canAdd =
    term.length > 0 && !options.some((defect) => defect.name.toLowerCase() === lower);

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const choose = (name: string) => {
    close();
    if (name !== value) onChange(name);
  };

  return (
    <div className="relative">
      <label htmlFor={inputId} className={labelClass}>
        Defect Name{!readOnly && <span className="text-fail"> *</span>}
      </label>

      {readOnly ? (
        <p id={inputId} className="min-h-11 content-center">
          {value || '–'}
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
              placeholder={defects.isPending ? 'Memuat daftar defect…' : 'Cari atau pilih defect'}
              disabled={disabled || defects.isPending}
              maxLength={MAX_NAME}
              value={open ? query : value}
              onFocus={() => setOpen(true)}
              onBlur={close}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') event.currentTarget.blur();
                if (event.key === 'Enter') {
                  event.preventDefault();
                  const exact = options.find((defect) => defect.name.toLowerCase() === lower);
                  if (exact) choose(exact.name);
                  else if (matches.length === 1) choose(matches[0]!.name);
                  else if (canAdd) choose(term);
                }
              }}
            />
            {value && !open && (
              <button
                type="button"
                aria-label="Hapus pilihan defect"
                disabled={disabled}
                onClick={() => onChange('')}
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
              className="border-line bg-surface absolute inset-x-0 z-20 mt-1 max-h-80 divide-y overflow-y-auto rounded-lg border shadow-lg"
            >
              {canAdd && (
                <li
                  role="option"
                  aria-selected={false}
                  // mousedown, agar pilihan tercatat sebelum input kehilangan fokus.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(term);
                  }}
                  className="text-accent hover:bg-canvas flex cursor-pointer items-center gap-2 p-3 text-sm font-semibold"
                >
                  <PlusIcon className="size-5 shrink-0" />
                  Tambah defect baru: “{term}”
                </li>
              )}
              {matches.length === 0 && !canAdd && (
                <li className="text-muted p-3 text-sm">Defect tidak ditemukan.</li>
              )}
              {matches.map((defect) => (
                <li
                  key={`${defect.area}|${defect.name}`}
                  role="option"
                  aria-selected={defect.name === value}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(defect.name);
                  }}
                  className={cn(
                    'hover:bg-canvas cursor-pointer p-3',
                    defect.name === value && 'bg-accent-soft',
                  )}
                >
                  <span className="block text-sm font-semibold">{defect.name}</span>
                  {defect.description && (
                    <span className="text-muted block text-xs">{defect.description}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {!open && value && (
        <p className="text-muted mt-1 text-xs">
          {selected?.description || 'Defect baru, belum ada di master defect.'}
        </p>
      )}
      {defects.error && (
        <p role="alert" className="text-fail mt-1 text-sm">
          {errorMessage(defects.error)}
        </p>
      )}
    </div>
  );
}
