import { useQuery } from '@tanstack/react-query';
import {
  type FormEvent,
  type ReactNode,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { apiRequest, errorMessage } from '@/lib/api-client';

import {
  adminApi,
  exportUrl,
  useAdminAll,
  useAdminMutation,
  useAdminPage,
} from './admin-api';
import { AdminActionButton, ModalCloseButton } from './admin-ui';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'time' | 'password' | 'select' | 'checkbox' | 'textarea';
  options?: { value: string; label: string }[];
  /** Saran isian untuk kolom teks bebas. */
  suggestions?: string[];
  required?: boolean;
  requiredOnCreate?: boolean;
  omitIfEmpty?: boolean;
  maxLength?: number;
  wide?: boolean;
}

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  sortKey: string;
  filterParam?: string;
  value: (row: T) => string | number | boolean;
}

type Row = { id: string | number };
type FormValues = Record<string, string | boolean>;

interface Props<T extends Row> {
  title: string;
  /** Segmen setelah /admin/, mis. po-masters. */
  path: string;
  columns: Column<T>[];
  fields: Field[];
  /** Nilai awal formulir tambah. */
  blank: FormValues;
  toForm: (row: T) => FormValues;
  /** false: API mengembalikan seluruh daftar tanpa halaman (mis. Point SOP). */
  paged?: boolean;
  /** true: search, sort, filter, dan pagination dijalankan di server tanpa memuat semua baris sekaligus. */
  serverPaged?: boolean;
  exportPath?: string;
  importable?: boolean;
  describe: (row: T) => string;
  note?: ReactNode;
  deletable?: boolean;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export interface FilterOption {
  value: string;
  label?: string;
  count: number;
}

export function ColumnFilterMenu({
  header,
  options,
  selectedValues,
  currentSort,
  anchorElement,
  loading = false,
  loadError,
  onSort,
  onCancel,
  onApply,
}: {
  header: string;
  options: FilterOption[];
  selectedValues: string[] | null | undefined;
  currentSort: 'asc' | 'desc' | null;
  anchorElement: HTMLElement | null;
  loading?: boolean;
  loadError?: unknown;
  onSort: (order: 'asc' | 'desc') => void;
  onCancel: () => void;
  onApply: (values: string[] | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState(
    selectedValues == null ? options.map((option) => option.value) : selectedValues,
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(
    null,
  );
  const visibleOptions = options.filter((option) =>
    `${option.label ?? ''} ${option.value}`
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );
  const visibleSelected =
    visibleOptions.length > 0 && visibleOptions.every((option) => draft.includes(option.value));
  const dateColumn = /date|tanggal/i.test(header);
  const timeColumn = /time|jam/i.test(header);
  const ascendingLabel = dateColumn
    ? 'Terlama → Terbaru'
    : timeColumn
      ? 'Paling awal → Paling akhir'
      : 'A → Z';
  const descendingLabel = dateColumn
    ? 'Terbaru → Terlama'
    : timeColumn
      ? 'Paling akhir → Paling awal'
      : 'Z → A';

  useLayoutEffect(() => {
    if (!anchorElement) return;
    const updatePosition = () => {
      const menu = menuRef.current;
      if (!menu || !anchorElement.isConnected) return;
      const margin = 8;
      const width = Math.min(224, Math.max(1, window.innerWidth - margin * 2));
      const maxHeight = Math.max(1, window.innerHeight - margin * 2);
      menu.style.width = `${width}px`;
      menu.style.maxHeight = `${maxHeight}px`;
      menu.style.overflowY = 'auto';
      const anchor = anchorElement.getBoundingClientRect();
      const height = Math.min(menu.scrollHeight, maxHeight);
      const fitsBelow = anchor.bottom + 4 + height <= window.innerHeight - margin;
      const top = fitsBelow
        ? anchor.bottom + 4
        : Math.max(margin, anchor.top - height - 4);
      const left = Math.min(
        Math.max(margin, anchor.right - width),
        Math.max(margin, window.innerWidth - width - margin),
      );
      setPosition({ top, left, width });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !menuRef.current?.contains(target) &&
        !anchorElement.contains(target)
      ) {
        onCancel();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [anchorElement, onCancel, search, visibleOptions.length, loading, loadError]);

  const toggleVisibleOptions = () => {
    const next = new Set(draft);
    for (const option of visibleOptions) {
      if (visibleSelected) next.delete(option.value);
      else next.add(option.value);
    }
    setDraft(options.filter((option) => next.has(option.value)).map((option) => option.value));
  };

  if (!anchorElement) return null;

  return createPortal(
    <div
      ref={menuRef}
      role="dialog"
      aria-label={`Filter ${header}`}
      className="border-line bg-surface fixed z-50 rounded-lg border p-2 text-left normal-case shadow-xl"
      style={{
        top: position?.top ?? 0,
        left: position?.left ?? 0,
        width: position?.width ?? 224,
        maxHeight: 'calc(100dvh - 16px)',
        overflowY: 'auto',
        visibility: position ? 'visible' : 'hidden',
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="grid gap-1">
        <button
          type="button"
          className={`flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-canvas ${currentSort === 'asc' ? 'text-accent font-semibold' : ''}`}
          onClick={() => onSort('asc')}
        >
          <span aria-hidden="true">↑</span>
          {ascendingLabel}
        </button>
        <button
          type="button"
          className={`flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-canvas ${currentSort === 'desc' ? 'text-accent font-semibold' : ''}`}
          onClick={() => onSort('desc')}
        >
          <span aria-hidden="true">↓</span>
          {descendingLabel}
        </button>
      </div>
      <div className="border-line mt-2 border-t pt-2">
        <p className="mb-1 text-xs font-semibold">{header}</p>
        <input
          type="search"
          aria-label={`Cari pilihan ${header}`}
          placeholder="Cari"
          className="border-line w-full rounded-md border px-2 py-1.5 text-xs font-normal"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className="mt-1 max-h-48 overflow-y-auto">
          <label className="flex items-center gap-2 rounded px-1 py-1 text-xs hover:bg-canvas">
            <input
              type="checkbox"
              checked={visibleSelected}
              disabled={visibleOptions.length === 0}
              onChange={toggleVisibleOptions}
            />
            <span className="font-semibold">(Pilih semua)</span>
          </label>
          {loading && <p className="text-muted px-1 py-2 text-xs">Memuat pilihan…</p>}
          {loadError != null && (
            <p role="alert" className="text-fail px-1 py-2 text-xs">
              {errorMessage(loadError)}
            </p>
          )}
          {!loading &&
            !loadError &&
            visibleOptions.map((option) => (
            <label
              key={option.value}
              className="flex items-center gap-2 rounded px-1 py-1 text-xs hover:bg-canvas"
            >
              <input
                type="checkbox"
                checked={draft.includes(option.value)}
                onChange={() =>
                  setDraft((current) =>
                    current.includes(option.value)
                      ? current.filter((value) => value !== option.value)
                      : [...current, option.value],
                  )
                }
              />
              <span className="min-w-0 flex-1 truncate">
                {option.label ?? (option.value || '–')}
              </span>
              <span className="text-muted">{option.count}</span>
            </label>
            ))}
          {!loading && !loadError && visibleOptions.length === 0 && (
            <p className="text-muted px-1 py-2 text-xs">Tidak ada pilihan.</p>
          )}
        </div>
      </div>
      <div className="border-line mt-2 flex items-center justify-between border-t pt-2">
        <button
          type="button"
          className="text-muted px-1 py-1 text-xs hover:text-ink"
          onClick={() => setDraft(options.map((option) => option.value))}
        >
          Bersihkan
        </button>
        <div className="flex gap-1">
          <button
            type="button"
            className="text-muted rounded px-2 py-1 text-xs hover:bg-canvas"
            onClick={onCancel}
          >
            Batal
          </button>
          <button
            type="button"
            className="bg-brand rounded px-3 py-1 text-xs font-semibold text-white"
            onClick={() =>
              onApply(draft.length === options.length ? null : draft)
            }
          >
            OK
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function payload(
  fields: Field[],
  values: FormValues,
): Record<string, unknown> {
  return Object.fromEntries(
    fields.flatMap((field): [string, unknown][] => {
      const value = values[field.name];
      if (field.omitIfEmpty && value === '') return [];
      if (field.type === 'number') return [[field.name, Number(value)]];
      if (field.type === 'checkbox') return [[field.name, value === true]];
      return [
        [
          field.name,
          typeof value === 'string' && field.type !== 'password' ? value.trim() : value,
        ],
      ];
    }),
  );
}

function FormField({
  field,
  value,
  required,
  onChange,
}: {
  field: Field;
  value: string | boolean;
  required: boolean;
  onChange: (value: string | boolean) => void;
}) {
  const id = `field-${field.name}`;
  const listId = `${id}-list`;

  if (field.type === 'checkbox') {
    return (
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="size-5"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        {field.label}
      </label>
    );
  }

  return (
    <div className={field.wide ? 'sm:col-span-2' : undefined}>
      <label htmlFor={id} className={labelClass}>
        {field.label}
        {required && <span className="text-fail"> *</span>}
      </label>
      {field.type === 'select' ? (
        <select
          id={id}
          className={inputClass}
          value={String(value)}
          onChange={(event) => onChange(event.target.value)}
        >
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : field.type === 'textarea' ? (
        <textarea
          id={id}
          className={`${inputClass} min-h-24 py-2`}
          maxLength={field.maxLength}
          value={String(value)}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <>
          <input
            id={id}
            type={field.type ?? 'text'}
            className={inputClass}
            required={required}
            maxLength={field.maxLength}
            autoComplete={field.type === 'password' ? 'new-password' : undefined}
            list={field.suggestions ? listId : undefined}
            min={field.type === 'number' ? 1 : undefined}
            value={String(value)}
            onChange={(event) => onChange(event.target.value)}
          />
          {field.suggestions && (
            <datalist id={listId}>
              {field.suggestions.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Tabel master dengan cari, tambah, ubah, hapus, import, dan ekspor CSV.
 * Dipakai bersama oleh Master PO, Master Defect, Master Point SOP, dan Master User.
 */
export function MasterManager<T extends Row>({
  title,
  path,
  columns,
  fields,
  blank,
  toForm,
  paged = true,
  serverPaged = false,
  exportPath,
  importable = false,
  describe,
  note,
  deletable = true,
}: Props<T>) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [columnFilters, setColumnFilters] = useState<Record<string, string[] | null>>({});
  const [openFilterKey, setOpenFilterKey] = useState<string | null>(null);
  const [openFilterAnchor, setOpenFilterAnchor] = useState<HTMLElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState({ sortBy: '', sortOrder: 'asc' as 'asc' | 'desc' });
  const [editing, setEditing] = useState<{
    mode: 'view' | 'edit' | 'create';
    id: string | number | null;
    values: FormValues;
  } | null>(null);
  const [notice, setNotice] = useState('');
  const [bulkNotice, setBulkNotice] = useState<{ text: string; error: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pageCheckboxRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');

  const deferredSearch = useDeferredValue(search.trim());
  const serverFilterParams = serverPaged
    ? Object.fromEntries(
        columns.flatMap((col) => {
          const selected = columnFilters[col.sortKey];
          if (!col.filterParam || selected == null) return [];
          return [[col.filterParam, JSON.stringify(selected)]];
        }),
      )
    : {};

  const allRows = useAdminAll<T>(path, paged, !serverPaged);
  const previewPage = useAdminPage<T>(
    path,
    {
      page,
      limit: pageSize,
      ...(deferredSearch ? { q: deferredSearch } : {}),
      ...(sort.sortBy ? { sortBy: sort.sortBy, sortOrder: sort.sortOrder } : {}),
      ...serverFilterParams,
    },
    serverPaged || (paged && !allRows.data),
  );
  const facetQuery = useQuery({
    queryKey: ['admin', path, 'facets', openFilterKey, deferredSearch],
    enabled: serverPaged && openFilterKey !== null,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const sp = new URLSearchParams({ field: openFilterKey ?? '' });
      if (deferredSearch) sp.set('q', deferredSearch);
      return (await apiRequest<FilterOption[]>(`/admin/${path}/facets?${sp}`, { signal })).data;
    },
  });
  const sourceRows = serverPaged
    ? (previewPage.data?.items ?? [])
    : (allRows.data ?? previewPage.data?.items ?? []);
  const filterOptions = new Map(
    columns.map((column) => {
      if (serverPaged) {
        return [
          column.sortKey,
          openFilterKey === column.sortKey ? (facetQuery.data ?? []) : [],
        ];
      }
      const counts = new Map<string, number>();
      for (const row of sourceRows) {
        const value = String(column.value(row));
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
      return [
        column.sortKey,
        [...counts.entries()]
          .map(([value, count]) => ({ value, count }))
          .sort((a, b) =>
            a.value.localeCompare(b.value, undefined, { numeric: true, sensitivity: 'base' }),
          ),
      ];
    }),
  );
  const hasAll = !serverPaged && allRows.data !== undefined;
  const filteredRows = hasAll
    ? sourceRows.filter((row) => {
        const searchText = search.trim().toLocaleLowerCase();
        if (
          searchText &&
          !columns.some((column) =>
            String(column.value(row)).toLocaleLowerCase().includes(searchText),
          )
        ) {
          return false;
        }
        return columns.every((column) => {
          const selectedValues = columnFilters[column.sortKey];
          return selectedValues == null || selectedValues.includes(String(column.value(row)));
        });
      })
    : sourceRows;
  const sortedRows = hasAll
    ? [...filteredRows].sort((a, b) => {
        const column = columns.find((item) => item.sortKey === sort.sortBy);
        if (!column) return 0;
        const left = column.value(a);
        const right = column.value(b);
        const order =
          typeof left === 'number' && typeof right === 'number'
            ? left - right
            : String(left).localeCompare(String(right), undefined, {
                numeric: true,
                sensitivity: 'base',
              });
        return sort.sortOrder === 'asc' ? order : -order;
      })
    : filteredRows;
  const totalCount = hasAll ? sortedRows.length : (previewPage.data?.meta.total ?? sortedRows.length);
  const totalPages = hasAll
    ? Math.ceil(sortedRows.length / pageSize)
    : (previewPage.data?.meta.totalPages ?? 1);
  const rows = hasAll ? sortedRows.slice((page - 1) * pageSize, page * pageSize) : sortedRows;
  const loading = sourceRows.length === 0 && previewPage.isPending && allRows.isPending;
  const loadError = allRows.error ?? previewPage.error;
  const allVisibleSelected =
    rows.length > 0 && rows.every((row) => selectedIds.has(String(row.id)));
  const someVisibleSelected = rows.some((row) => selectedIds.has(String(row.id)));

  const save = useAdminMutation(async () => {
    if (!editing) return;
    const body = payload(fields, editing.values);
    if (editing.id === null) await adminApi.create(path, body);
    else await adminApi.update(path, editing.id, body);
  });
  const remove = useAdminMutation((id: string | number) => adminApi.remove<unknown>(path, id));
  const removeSelected = useAdminMutation(async (ids: string[]) => {
    const results = await Promise.allSettled(
      ids.map((id) => adminApi.remove<{ deactivated?: boolean }>(path, id)),
    );
    return {
      completed: results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value.data] : [],
      ),
      failures: results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason] : [],
      ),
    };
  });
  const importFile = useAdminMutation((file: File) => adminApi.importCsv(path, file, importMode));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (editing && !dialog.open) dialog.showModal();
    else if (!editing && dialog.open) dialog.close();
  }, [editing]);

  useEffect(() => {
    if (pageCheckboxRef.current) {
      pageCheckboxRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, {
      onSuccess: () => {
        setNotice(editing?.mode === 'create' ? 'Data ditambahkan.' : 'Perubahan disimpan.');
        setEditing(null);
      },
    });
  };

  const onDelete = (row: T) => {
    if (!window.confirm(`Hapus data ini?\n\n${describe(row)}`)) return;
    remove.mutate(row.id, {
      onSuccess: (response) => {
        setPage(1);
        setSelectedIds((current) => {
          const next = new Set(current);
          next.delete(String(row.id));
          return next;
        });
        const result = (response as { data?: { deactivated?: boolean } } | undefined)?.data;
        setNotice(
          result?.deactivated
            ? 'Data memiliki riwayat, jadi hanya dinonaktifkan.'
            : 'Data dihapus.',
        );
      },
    });
  };

  const onDeleteSelected = () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    if (!window.confirm(`Hapus ${ids.length} data yang dipilih?`)) return;
    setBulkNotice(null);
    removeSelected.mutate(ids, {
      onSuccess: ({ completed, failures }) => {
        setSelectedIds(new Set());
        setPage(1);
        const deactivated = completed.filter(
          (item) => item && typeof item === 'object' && item.deactivated,
        ).length;
        const message = `${completed.length} data berhasil diproses${deactivated ? `; ${deactivated} data yang memiliki riwayat dinonaktifkan` : ''}.`;
        setBulkNotice({
          text: failures.length
            ? `${message} ${failures.length} data gagal dihapus: ${errorMessage(failures[0])}`
            : message,
          error: failures.length > 0,
        });
      },
    });
  };

  const togglePageSelection = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const row of rows) {
        const id = String(row.id);
        if (allVisibleSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (
      importMode === 'replace' &&
      !window.confirm('Seluruh isi master lama akan diganti dengan isi file ini. Lanjutkan?')
    ) {
      if (fileInput.current) fileInput.current.value = '';
      return;
    }
    importFile.mutate(file, {
      onSuccess: (response) => {
        const { added, updated, skipped } = response.data;
        setNotice(`Import selesai: ${added} ditambah, ${updated} diperbarui, ${skipped} dilewati.`);
        setPage(1);
        setSelectedIds(new Set());
      },
      onSettled: () => {
        if (fileInput.current) fileInput.current.value = '';
      },
    });
  };

  const error = loadError ?? save.error ?? remove.error ?? removeSelected.error ?? importFile.error;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="mr-auto text-xl font-bold">{title}</h2>
        <input
          type="search"
          aria-label={`Cari ${title}`}
          placeholder="Filter semua kolom…"
          className={`${inputClass} max-w-56`}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
            setSelectedIds(new Set());
          }}
        />
        {deletable && selectedIds.size > 0 && (
          <Button
            variant="outline"
            className="text-fail"
            disabled={removeSelected.isPending}
            onClick={onDeleteSelected}
          >
            {removeSelected.isPending
              ? 'Menghapus…'
              : `Hapus dipilih (${selectedIds.size})`}
          </Button>
        )}
        <Button onClick={() => setEditing({ mode: 'create', id: null, values: { ...blank } })}>
          + Tambah
        </Button>
        {exportPath && (
          <Button asChild variant="outline">
            <a href={exportUrl(exportPath)}>Ekspor CSV</a>
          </Button>
        )}
      </div>

      {importable && (
        <div className="border-line bg-surface flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm">
          <span className="font-semibold">Import CSV / Excel</span>
          <select
            aria-label="Mode import"
            className={`${inputClass} max-w-64`}
            value={importMode}
            onChange={(event) => setImportMode(event.target.value as 'append' | 'replace')}
          >
            <option value="append">Tambah / perbarui data yang ada</option>
            <option value="replace">Ganti seluruh isi master</option>
          </select>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            aria-label="File CSV atau Excel"
            disabled={importFile.isPending}
            onChange={(event) => onFile(event.target.files?.[0])}
          />
          <Button asChild variant="outline" className="min-h-9 px-3 text-xs">
            <a href={exportUrl(`${path}-template`, { format: 'xlsx' })}>Template Excel</a>
          </Button>
          <Button asChild variant="outline" className="min-h-9 px-3 text-xs">
            <a href={exportUrl(`${path}-template`, { format: 'csv' })}>Template CSV</a>
          </Button>
          {importFile.isPending && <span className="text-muted">Mengimpor…</span>}
        </div>
      )}

      {note && <p className="text-muted text-sm">{note}</p>}
      {notice && (
        <p role="status" className="bg-ok-soft text-ok rounded-lg px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      {bulkNotice && (
        <p
          role={bulkNotice.error ? 'alert' : 'status'}
          className={
            bulkNotice.error
              ? 'bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm'
              : 'bg-ok-soft text-ok rounded-lg px-3 py-2 text-sm'
          }
        >
          {bulkNotice.text}
        </p>
      )}
      {error && (
        <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
          {errorMessage(error)}
        </p>
      )}
      {!serverPaged && allRows.isPending && previewPage.data && (
        <p role="status" className="text-muted text-sm">
          Memuat seluruh data untuk filter dan pagination; baris awal ditampilkan sementara.
        </p>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="master-dialog-title"
        className="bg-surface text-ink m-auto max-h-[90dvh] w-[min(48rem,calc(100%-2rem))] overflow-y-auto rounded-xl p-0 shadow-xl backdrop:bg-black/50"
        onClose={() => setEditing(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setEditing(null);
        }}
      >
        {editing && (
          <div className="p-5">
            {editing.mode === 'view' ? (
              <>
                <div className="mb-4 flex items-start justify-between gap-3">
                  <h3 id="master-dialog-title" className="text-lg font-bold">
                    Detail {title}
                  </h3>
                  <ModalCloseButton onClick={() => setEditing(null)} />
                </div>
                <dl className="grid gap-3 sm:grid-cols-2">
                  {fields
                    .filter((field) => field.type !== 'password')
                    .map((field) => {
                      const rawValue = editing.values[field.name] ?? '';
                      const value =
                        field.type === 'checkbox'
                          ? rawValue === true
                            ? 'Aktif'
                            : 'Nonaktif'
                          : field.type === 'select'
                            ? (field.options?.find((option) => option.value === rawValue)?.label ??
                              String(rawValue))
                            : String(rawValue) || '–';
                      return (
                        <div key={field.name} className={field.wide ? 'sm:col-span-2' : undefined}>
                          <dt className="text-muted text-xs font-semibold">{field.label}</dt>
                          <dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value}</dd>
                        </div>
                      );
                    })}
                </dl>
                <div className="mt-5 flex justify-end gap-2">
                  <Button
                    onClick={() =>
                      setEditing({ ...editing, mode: 'edit', values: { ...editing.values } })
                    }
                  >
                    Ubah
                  </Button>
                  <Button variant="outline" onClick={() => setEditing(null)}>
                    Tutup
                  </Button>
                </div>
              </>
            ) : (
              <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-start justify-between gap-3 sm:col-span-2">
                  <h3 id="master-dialog-title" className="text-lg font-bold">
                    {editing.mode === 'create' ? `Tambah ${title}` : `Ubah ${title}`}
                  </h3>
                  <ModalCloseButton onClick={() => setEditing(null)} />
                </div>
                {fields.map((field) => (
                  <FormField
                    key={field.name}
                    field={field}
                    value={editing.values[field.name] ?? ''}
                    required={
                      field.required ||
                      (field.requiredOnCreate === true && editing.mode === 'create')
                    }
                    onChange={(value) =>
                      setEditing({ ...editing, values: { ...editing.values, [field.name]: value } })
                    }
                  />
                ))}
                <div className="flex gap-3 sm:col-span-2">
                  <Button type="submit" disabled={save.isPending}>
                    {save.isPending ? 'Menyimpan…' : 'Simpan'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    Batal
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </dialog>

      <div className="border-line bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-canvas text-muted text-xs uppercase">
            <tr>
              {deletable && (
                <th className="w-10 px-3 py-2">
                  <input
                    ref={pageCheckboxRef}
                    type="checkbox"
                    aria-label="Pilih semua pada halaman"
                    checked={allVisibleSelected}
                    onChange={togglePageSelection}
                  />
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.header}
                  className="relative px-3 py-2 font-semibold whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Urutkan berdasarkan ${column.header}`}
                      onClick={() => {
                        setSort((current) => ({
                          sortBy: column.sortKey,
                          sortOrder:
                            current.sortBy === column.sortKey && current.sortOrder === 'asc'
                              ? 'desc'
                              : 'asc',
                        }));
                        setPage(1);
                      }}
                      className="inline-flex items-center gap-1 hover:text-ink"
                    >
                      {column.header}
                      <span
                        aria-hidden="true"
                        className={sort.sortBy === column.sortKey ? 'text-accent' : 'text-muted'}
                      >
                        {sort.sortBy === column.sortKey
                          ? sort.sortOrder === 'asc'
                            ? '↑'
                            : '↓'
                          : '↕'}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Filter ${column.header}`}
                      aria-expanded={openFilterKey === column.sortKey}
                      onClick={(event) => {
                        if (openFilterKey === column.sortKey) {
                          setOpenFilterKey(null);
                          setOpenFilterAnchor(null);
                        } else {
                          setOpenFilterKey(column.sortKey);
                          setOpenFilterAnchor(event.currentTarget);
                        }
                      }}
                      className={
                        columnFilters[column.sortKey]
                          ? 'text-accent hover:text-ink'
                          : 'text-muted hover:text-ink'
                      }
                    >
                      <svg
                        viewBox="0 0 16 16"
                        aria-hidden="true"
                        className="size-3 fill-current"
                      >
                        <path d="M1 2h14L9.5 8v4.5l-3 1V8L1 2Z" />
                      </svg>
                    </button>
                  </div>
                  {openFilterKey === column.sortKey && (
                    <ColumnFilterMenu
                      key={`${column.sortKey}-${serverPaged ? facetQuery.isPending : allRows.isPending}`}
                      header={column.header}
                      options={filterOptions.get(column.sortKey) ?? []}
                      selectedValues={columnFilters[column.sortKey]}
                      currentSort={sort.sortBy === column.sortKey ? sort.sortOrder : null}
                      anchorElement={openFilterAnchor}
                      loading={serverPaged ? facetQuery.isPending : allRows.isPending}
                      loadError={serverPaged ? facetQuery.error : allRows.error}
                      onSort={(order) => {
                        setSort({ sortBy: column.sortKey, sortOrder: order });
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                      onCancel={() => {
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                      onApply={(values) => {
                        setColumnFilters((current) => ({
                          ...current,
                          [column.sortKey]: values,
                        }));
                        setPage(1);
                        setSelectedIds(new Set());
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                    />
                  )}
                </th>
              ))}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {loading && (
              <tr>
                <td
                  className="text-muted px-3 py-4"
                  colSpan={columns.length + 1 + (deletable ? 1 : 0)}
                >
                  Memuat…
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td
                  className="text-muted px-3 py-4"
                  colSpan={columns.length + 1 + (deletable ? 1 : 0)}
                >
                  Tidak ada data.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id}>
                {deletable && (
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${describe(row)}`}
                      checked={selectedIds.has(String(row.id))}
                      onChange={() =>
                        setSelectedIds((current) => {
                          const next = new Set(current);
                          if (next.has(String(row.id))) next.delete(String(row.id));
                          else next.add(String(row.id));
                          return next;
                        })
                      }
                    />
                  </td>
                )}
                {columns.map((column) => (
                  <td key={column.header} className="px-3 py-2 align-top">
                    {column.cell(row)}
                  </td>
                ))}
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <div className="inline-flex gap-1.5">
                    <AdminActionButton
                      onClick={() =>
                        setEditing({ mode: 'view', id: row.id, values: toForm(row) })
                      }
                    >
                      Lihat
                    </AdminActionButton>
                    <AdminActionButton
                      onClick={() =>
                        setEditing({ mode: 'edit', id: row.id, values: toForm(row) })
                      }
                    >
                      Ubah
                    </AdminActionButton>
                    {deletable && (
                      <AdminActionButton
                        tone="danger"
                        onClick={() => onDelete(row)}
                      >
                        Hapus
                      </AdminActionButton>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <label htmlFor={`page-size-${path}`} className="text-muted">
            Tampilkan
          </label>
          <select
            id={`page-size-${path}`}
            aria-label="Jumlah data per halaman"
            className={`${inputClass} w-20`}
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <span className="text-muted">
            {loading
              ? 'Memuat data…'
              : totalCount === 0
                ? '0 data'
                : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, totalCount)} dari ${totalCount} data`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted">
            Halaman {page} dari {Math.max(totalPages, 1)}
          </span>
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Sebelumnya
          </Button>
          <Button
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </section>
  );
}
