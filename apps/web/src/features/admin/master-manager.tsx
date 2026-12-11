import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import { adminApi, exportUrl, useAdminList, useAdminMutation, useAdminPage } from './admin-api';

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
  exportPath?: string;
  importable?: boolean;
  describe: (row: T) => string;
  note?: ReactNode;
  deletable?: boolean;
}

const PAGE_SIZE = 25;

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
  exportPath,
  importable = false,
  describe,
  note,
  deletable = true,
}: Props<T>) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ sortBy: '', sortOrder: 'asc' as 'asc' | 'desc' });
  const [editing, setEditing] = useState<{
    mode: 'view' | 'edit' | 'create';
    id: string | number | null;
    values: FormValues;
  } | null>(null);
  const [notice, setNotice] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');

  const pagedQuery = useAdminPage<T>(
    path,
    { q: search, page, limit: PAGE_SIZE, ...sort },
    paged,
  );
  const listQuery = useAdminList<T>(path, !paged);
  const rows = paged
    ? (pagedQuery.data?.items ?? [])
    : (listQuery.data ?? [])
        .filter((row) =>
          search.trim()
            ? columns.some((column) =>
                String(column.value(row))
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
              )
            : true,
        )
        .sort((a, b) => {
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
        });
  const meta = paged ? pagedQuery.data?.meta : undefined;
  const loading = paged ? pagedQuery.isPending : listQuery.isPending;
  const loadError = paged ? pagedQuery.error : listQuery.error;

  const save = useAdminMutation(async () => {
    if (!editing) return;
    const body = payload(fields, editing.values);
    if (editing.id === null) await adminApi.create(path, body);
    else await adminApi.update(path, editing.id, body);
  });
  const remove = useAdminMutation((id: string | number) => adminApi.remove<unknown>(path, id));
  const importFile = useAdminMutation((file: File) => adminApi.importCsv(path, file, importMode));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (editing && !dialog.open) dialog.showModal();
    else if (!editing && dialog.open) dialog.close();
  }, [editing]);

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
        const result = (response as { data?: { deactivated?: boolean } } | undefined)?.data;
        setNotice(
          result?.deactivated
            ? 'Point sudah dipakai checklist, jadi hanya dinonaktifkan.'
            : 'Data dihapus.',
        );
      },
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
      },
      onSettled: () => {
        if (fileInput.current) fileInput.current.value = '';
      },
    });
  };

  const error = loadError ?? save.error ?? remove.error ?? importFile.error;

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
          }}
        />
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
          <span className="font-semibold">Import CSV</span>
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
            accept=".csv,text/csv"
            aria-label="File CSV"
            disabled={importFile.isPending}
            onChange={(event) => onFile(event.target.files?.[0])}
          />
          {importFile.isPending && <span className="text-muted">Mengimpor…</span>}
        </div>
      )}

      {note && <p className="text-muted text-sm">{note}</p>}
      {notice && (
        <p role="status" className="bg-ok-soft text-ok rounded-lg px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
          {errorMessage(error)}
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
                <h3 id="master-dialog-title" className="mb-4 text-lg font-bold">
                  Detail {title}
                </h3>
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
                <h3 id="master-dialog-title" className="text-lg font-bold sm:col-span-2">
                  {editing.mode === 'create' ? `Tambah ${title}` : `Ubah ${title}`}
                </h3>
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
              {columns.map((column) => (
                <th key={column.header} className="px-3 py-2 font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    aria-label={`Urutkan berdasarkan ${column.header}`}
                    onClick={() =>
                      setSort((current) => ({
                        sortBy: column.sortKey,
                        sortOrder:
                          current.sortBy === column.sortKey && current.sortOrder === 'asc'
                            ? 'desc'
                            : 'asc',
                      }))
                    }
                    className="hover:text-ink"
                  >
                    {column.header}
                    {sort.sortBy === column.sortKey ? (sort.sortOrder === 'asc' ? ' ↑' : ' ↓') : ''}
                  </button>
                </th>
              ))}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {loading && (
              <tr>
                <td className="text-muted px-3 py-4" colSpan={columns.length + 1}>
                  Memuat…
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td className="text-muted px-3 py-4" colSpan={columns.length + 1}>
                  Tidak ada data.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((column) => (
                  <td key={column.header} className="px-3 py-2 align-top">
                    {column.cell(row)}
                  </td>
                ))}
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="text-accent px-2 py-1 font-semibold"
                    onClick={() =>
                      setEditing({ mode: 'view', id: row.id, values: toForm(row) })
                    }
                  >
                    Lihat
                  </button>
                  <button
                    type="button"
                    className="text-accent px-2 py-1 font-semibold"
                    onClick={() =>
                      setEditing({ mode: 'edit', id: row.id, values: toForm(row) })
                    }
                  >
                    Ubah
                  </button>
                  {deletable && (
                    <button
                      type="button"
                      className="text-fail px-2 py-1 font-semibold"
                      onClick={() => onDelete(row)}
                    >
                      Hapus
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">
            {meta.total} data · halaman {meta.page} dari {Math.max(meta.totalPages, 1)}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Sebelumnya
            </Button>
            <Button
              variant="outline"
              disabled={page >= meta.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Berikutnya
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
