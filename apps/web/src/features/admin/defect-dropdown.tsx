import type { DefectOptionDto } from '@rqc/shared';
import { useQuery } from '@tanstack/react-query';
import { useId, useMemo, useState } from 'react';

import { inputClass } from '@/components/forms/field-styles';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export function useAdminDefectOptions() {
  return useQuery({
    queryKey: ['admin', 'defect-options'],
    queryFn: async ({ signal }) =>
      (await apiRequest<DefectOptionDto[]>('/admin/defect-options', { signal })).data,
    staleTime: 30 * 60_000,
  });
}

/** Dropdown searchable untuk memilih Defect Name dari Master Defect. */
export function AdminDefectDropdown({
  value,
  ariaLabel,
  placeholder = 'Cari atau pilih Defect Name',
  disabled,
  className,
  onSelect,
}: {
  value: string;
  ariaLabel: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  onSelect: (defectName: string) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const options = useAdminDefectOptions();

  const filtered = useMemo(() => {
    const list = options.data ?? [];
    const seen = new Set<string>();
    const unique: DefectOptionDto[] = [];
    for (const item of list) {
      if (seen.has(item.name)) continue;
      seen.add(item.name);
      unique.push(item);
    }
    const q = query.trim().toLowerCase();
    return q
      ? unique.filter(
          (item) =>
            item.name.toLowerCase().includes(q) || item.area.toLowerCase().includes(q),
        )
      : unique;
  }, [options.data, query]);

  return (
    <div className={cn('relative', className)}>
      <input
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        className={inputClass}
        value={open ? query : value}
        onFocus={() => {
          setQuery(value);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          if (!open) setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            event.currentTarget.blur();
          }
        }}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="border-line bg-surface absolute inset-x-0 z-30 mt-1 max-h-60 divide-y overflow-y-auto rounded-lg border shadow-lg"
        >
          {options.isPending && <li className="text-muted p-2.5 text-xs">Memuat defect…</li>}
          {!options.isPending && filtered.length === 0 && (
            <li className="text-muted p-2.5 text-xs">Defect tidak ditemukan.</li>
          )}
          {filtered.map((item) => {
            const active = item.name === value;
            return (
              <li
                key={`${item.area}-${item.name}`}
                role="option"
                aria-selected={active}
                onMouseDown={(event) => {
                  event.preventDefault();
                  setOpen(false);
                  setQuery('');
                  onSelect(item.name);
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs',
                  active ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-canvas',
                )}
              >
                <span>{item.name}</span>
                <span className="text-muted text-[11px]">{item.area}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
