import type { AdminFindingRowDto, PaginationMeta } from '@rqc/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { apiRequest, apiUrl, errorMessage } from '@/lib/api-client';

import { exportUrl, type Params } from './admin-api';
import { AdminDefectDropdown } from './defect-dropdown';
import { ColumnFilterMenu } from './master-manager';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

type FindingSortKey = 'date' | 'factory' | 'rqc' | 'area' | 'defectName' | 'qty';
type ColumnFilterKey = FindingSortKey;

interface FacetItem {
  value: string;
  count: number;
}

interface FindingsFacetsDto {
  dates: FacetItem[];
  factories: FacetItem[];
  rqcs: FacetItem[];
  areas: FacetItem[];
  defects: FacetItem[];
  qtys: FacetItem[];
}

const COLUMNS: { key: ColumnFilterKey; label: string; extraClass?: string }[] = [
  { key: 'date', label: 'Tanggal' },
  { key: 'factory', label: 'Factory / Cell' },
  { key: 'rqc', label: 'RQC' },
  { key: 'area', label: 'Area / Point SOP' },
  { key: 'defectName', label: 'Defect Name', extraClass: 'min-w-60' },
  { key: 'qty', label: 'Qty', extraClass: 'w-28' },
];

const INITIAL_FILTERS: Record<ColumnFilterKey, string[] | null> = {
  date: null,
  factory: null,
  rqc: null,
  area: null,
  defectName: null,
  qty: null,
};

function serializeFilterParams(filters: Record<ColumnFilterKey, string[] | null>): Params {
  return {
    filterDate: filters.date ? JSON.stringify(filters.date) : undefined,
    filterFactory: filters.factory ? JSON.stringify(filters.factory) : undefined,
    filterRqc: filters.rqc ? JSON.stringify(filters.rqc) : undefined,
    filterArea: filters.area ? JSON.stringify(filters.area) : undefined,
    filterDefect: filters.defectName ? JSON.stringify(filters.defectName) : undefined,
    filterQty: filters.qty ? JSON.stringify(filters.qty) : undefined,
  };
}

function buildSearchParams(params: Params): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  return sp;
}

function FindingPhotoThumb({ photoId, alt }: { photoId: string; alt: string }) {
  const [broken, setBroken] = useState(false);
  const src = apiUrl(`/dashboard/photos/${photoId}`);
  if (broken) {
    return (
      <span
        title="File foto tidak ditemukan di server lokal"
        className="border-line bg-canvas text-muted inline-flex h-12 items-center rounded-md border px-2 text-[11px]"
      >
        Foto tidak ada
      </span>
    );
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" title="Lihat foto defect">
      <img
        src={src}
        alt={alt}
        className="border-line size-12 rounded-md border object-cover"
        onError={() => setBroken(true)}
      />
    </a>
  );
}

export function FindingsPage() {
  const queryClient = useQueryClient();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [factory, setFactory] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [sort, setSort] = useState<{ sortBy: '' | FindingSortKey; sortOrder: 'asc' | 'desc' }>({
    sortBy: '',
    sortOrder: 'asc',
  });
  const [columnFilters, setColumnFilters] =
    useState<Record<ColumnFilterKey, string[] | null>>(INITIAL_FILTERS);
  const [openFilterKey, setOpenFilterKey] = useState<ColumnFilterKey | null>(null);
  const [openFilterAnchor, setOpenFilterAnchor] = useState<HTMLButtonElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkDefect, setBulkDefect] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const pageCheckboxRef = useRef<HTMLInputElement>(null);

  const filterParams = useMemo<Params>(
    () => ({
      from: from || undefined,
      to: to || undefined,
      factory: factory.trim() || undefined,
      q: q.trim() || undefined,
      ...serializeFilterParams(columnFilters),
    }),
    [from, to, factory, q, columnFilters],
  );

  const listParams = useMemo<Params>(
    () => ({
      page,
      limit: pageSize,
      sortBy: sort.sortBy || undefined,
      sortOrder: sort.sortBy ? sort.sortOrder : undefined,
      ...filterParams,
    }),
    [page, pageSize, sort, filterParams],
  );

  const query = useQuery({
    queryKey: ['admin', 'findings', listParams],
    queryFn: async ({ signal }) => {
      const sp = buildSearchParams(listParams);
      return (await apiRequest<AdminFindingRowDto[]>(`/admin/findings?${sp}`, { signal })) as {
        data: AdminFindingRowDto[];
        meta: PaginationMeta;
      };
    },
    placeholderData: keepPreviousData,
  });

  const facets = useQuery({
    queryKey: ['admin', 'findings', 'facets', { from, to, factory, q }],
    queryFn: async ({ signal }) => {
      const sp = buildSearchParams({
        from: from || undefined,
        to: to || undefined,
        factory: factory.trim() || undefined,
        q: q.trim() || undefined,
      });
      return (await apiRequest<FindingsFacetsDto>(`/admin/findings/facets?${sp}`, { signal })).data;
    },
  });

  const updateOne = useMutation({
    mutationFn: ({ id, change }: { id: string; change: { defectName?: string; qty?: number | null } }) =>
      apiRequest(`/admin/findings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(change),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'findings'] });
      setNotice('Data defect diperbarui.');
    },
  });

  const bulkUpdate = useMutation({
    mutationFn: ({ ids, defectName }: { ids: string[]; defectName: string }) =>
      apiRequest<{ updated: number }>('/admin/findings/bulk', {
        method: 'PATCH',
        body: JSON.stringify({ ids, defectName }),
      }),
    onSuccess: async (res) => {
      setSelectedIds(new Set());
      setBulkDefect('');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'findings'] });
      setNotice(`${res.data.updated} temuan defect berhasil diperbarui.`);
    },
  });

  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;
  const allVisibleSelected = rows.length > 0 && rows.every((row) => selectedIds.has(row.id));
  const someVisibleSelected = rows.some((row) => selectedIds.has(row.id)) && !allVisibleSelected;

  useEffect(() => {
    if (pageCheckboxRef.current) pageCheckboxRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  const toggleAll = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const row of rows) {
        if (allVisibleSelected) next.delete(row.id);
        else next.add(row.id);
      }
      return next;
    });
  };

  const sortBy = (key: FindingSortKey) => {
    setSort((current) => ({
      sortBy: key,
      sortOrder: current.sortBy === key && current.sortOrder === 'asc' ? 'desc' : 'asc',
    }));
    setPage(1);
  };

  const optionsFor = (key: ColumnFilterKey) => {
    const data = facets.data;
    if (!data) return [];
    const map: Record<ColumnFilterKey, FacetItem[]> = {
      date: data.dates,
      factory: data.factories,
      rqc: data.rqcs,
      area: data.areas,
      defectName: data.defects,
      qty: data.qtys,
    };
    return map[key].map(({ value, count }) => ({
      value,
      count,
      label: key === 'qty' && value === '' ? '(Kosong)' : value,
    }));
  };

  const hasHeaderFilters = Object.values(columnFilters).some((v) => v !== null);
  const error = query.error ?? updateOne.error ?? bulkUpdate.error;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Edit Defect Massal</h2>
          <p className="text-muted mt-1 text-sm">
            Pilih satu atau banyak temuan defect untuk memperbaiki Defect Name atau Qty sekaligus.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={exportUrl('/admin/findings-export', filterParams)}
            className="border-line bg-surface hover:bg-canvas rounded-lg border px-3 py-2 text-sm font-medium"
          >
            Ekspor CSV
          </a>
          <a
            href={exportUrl('/admin/findings-export-xlsx', filterParams)}
            className="border-line bg-surface hover:bg-canvas rounded-lg border px-3 py-2 text-sm font-medium"
          >
            Ekspor Excel
          </a>
          <a
            href={exportUrl('/admin/findings-export-pdf', filterParams)}
            className="border-line bg-surface hover:bg-canvas rounded-lg border px-3 py-2 text-sm font-medium"
          >
            Ekspor PDF
          </a>
        </div>
      </div>

      <div className="border-line bg-surface grid gap-3 rounded-xl border p-3 sm:grid-cols-4">
        <div>
          <label htmlFor="finding-from" className={labelClass}>
            Dari
          </label>
          <input
            id="finding-from"
            type="date"
            className={inputClass}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label htmlFor="finding-to" className={labelClass}>
            Sampai
          </label>
          <input
            id="finding-to"
            type="date"
            className={inputClass}
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label htmlFor="finding-factory" className={labelClass}>
            Factory
          </label>
          <input
            id="finding-factory"
            className={inputClass}
            placeholder="Mis. Factory 1 / Bottom 1"
            value={factory}
            onChange={(e) => {
              setFactory(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label htmlFor="finding-search" className={labelClass}>
            Cari Defect / Point / RQC
          </label>
          <input
            id="finding-search"
            type="search"
            className={inputClass}
            placeholder="Ketik untuk mencari…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {hasHeaderFilters && (
        <div className="flex items-center justify-between rounded-lg bg-accent-soft px-3 py-2 text-xs">
          <span className="text-accent font-medium">Filter header kolom sedang aktif.</span>
          <button
            type="button"
            className="text-accent font-semibold underline"
            onClick={() => {
              setColumnFilters(INITIAL_FILTERS);
              setPage(1);
            }}
          >
            Reset filter kolom
          </button>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="border-accent/30 bg-accent-soft flex flex-wrap items-end gap-3 rounded-xl border p-3">
          <div className="min-w-64 flex-1">
            <span className={labelClass}>
              Ganti Defect Name untuk {selectedIds.size} baris terpilih
            </span>
            <AdminDefectDropdown
              ariaLabel="Pilih Defect Name massal"
              value={bulkDefect}
              onSelect={setBulkDefect}
            />
          </div>
          <Button
            disabled={!bulkDefect || bulkUpdate.isPending}
            onClick={() =>
              bulkUpdate.mutate({ ids: [...selectedIds], defectName: bulkDefect })
            }
          >
            {bulkUpdate.isPending
              ? 'Menyimpan…'
              : `Ubah Defect Terpilih (${selectedIds.size})`}
          </Button>
          <Button variant="outline" onClick={() => setSelectedIds(new Set())}>
            Batal Pilih
          </Button>
        </div>
      )}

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

      <div className="border-line bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-canvas text-muted text-xs uppercase">
            <tr>
              <th className="w-10 px-3 py-2">
                <input
                  ref={pageCheckboxRef}
                  type="checkbox"
                  aria-label="Pilih semua temuan pada halaman"
                  checked={allVisibleSelected}
                  onChange={toggleAll}
                />
              </th>
              {COLUMNS.map(({ key, label, extraClass }) => (
                <th
                  key={key}
                  aria-sort={
                    sort.sortBy === key
                      ? sort.sortOrder === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className={`relative px-3 py-2 font-semibold whitespace-nowrap ${extraClass ?? ''}`}
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-ink"
                      onClick={() => sortBy(key)}
                    >
                      {label}
                      <span
                        aria-hidden="true"
                        className={sort.sortBy === key ? 'text-accent' : 'text-muted'}
                      >
                        {sort.sortBy === key ? (sort.sortOrder === 'asc' ? '↑' : '↓') : '↕'}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Filter ${label}`}
                      aria-expanded={openFilterKey === key}
                      onClick={(event) => {
                        if (openFilterKey === key) {
                          setOpenFilterKey(null);
                          setOpenFilterAnchor(null);
                        } else {
                          setOpenFilterKey(key);
                          setOpenFilterAnchor(event.currentTarget);
                        }
                      }}
                      className={
                        columnFilters[key] !== null ? 'text-accent' : 'text-muted hover:text-ink'
                      }
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3 fill-current">
                        <path d="M1 2h14L9.5 8v4.5l-3 1V8L1 2Z" />
                      </svg>
                    </button>
                  </div>
                  {openFilterKey === key && (
                    <ColumnFilterMenu
                      key={`${key}-${facets.isPending}`}
                      header={label}
                      options={optionsFor(key)}
                      selectedValues={columnFilters[key]}
                      currentSort={sort.sortBy === key ? sort.sortOrder : null}
                      anchorElement={openFilterAnchor}
                      loading={facets.isPending}
                      loadError={facets.error}
                      onSort={(order) => {
                        setSort({ sortBy: key, sortOrder: order });
                        setPage(1);
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                      onCancel={() => {
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                      onApply={(values) => {
                        setColumnFilters((current) => ({ ...current, [key]: values }));
                        setPage(1);
                        setSelectedIds(new Set());
                        setOpenFilterKey(null);
                        setOpenFilterAnchor(null);
                      }}
                    />
                  )}
                </th>
              ))}
              <th className="px-3 py-2 font-semibold whitespace-nowrap">Photo Defect</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {query.isPending && (
              <tr>
                <td colSpan={8} className="text-muted px-3 py-4">
                  Memuat…
                </td>
              </tr>
            )}
            {!query.isPending && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="text-muted px-3 py-4">
                  Tidak ada temuan defect.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id} className={selectedIds.has(row.id) ? 'bg-accent-soft/50' : undefined}>
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label={`Pilih ${row.defectName} ${row.date}`}
                    checked={selectedIds.has(row.id)}
                    onChange={() =>
                      setSelectedIds((current) => {
                        const next = new Set(current);
                        if (next.has(row.id)) next.delete(row.id);
                        else next.add(row.id);
                        return next;
                      })
                    }
                  />
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{row.date}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {row.factory} · {row.cell}
                </td>
                <td className="px-3 py-2">
                  <span className="block font-medium">{row.rqc}</span>
                  <span className="text-muted text-xs">{row.nik}</span>
                </td>
                <td className="px-3 py-2">
                  <span className="text-muted block text-xs">
                    {row.area}
                    {row.process ? ` · ${row.process}` : ''}
                  </span>
                  <span className="text-xs">{row.title}</span>
                </td>
                <td className="px-3 py-2">
                  <AdminDefectDropdown
                    ariaLabel={`Defect Name ${row.id}`}
                    value={row.defectName}
                    disabled={updateOne.isPending}
                    onSelect={(defectName) => {
                      if (defectName !== row.defectName) {
                        updateOne.mutate({ id: row.id, change: { defectName } });
                      }
                    }}
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    aria-label={`Qty ${row.id}`}
                    defaultValue={row.qty ?? ''}
                    key={`${row.id}-${row.qty}`}
                    className={inputClass}
                    onBlur={(event) => {
                      const raw = event.target.value.trim();
                      const parsed = raw === '' ? null : Number.parseInt(raw, 10);
                      if (raw !== '' && (!Number.isFinite(parsed) || (parsed ?? 0) < 1)) return;
                      if (parsed !== row.qty) {
                        updateOne.mutate({ id: row.id, change: { qty: parsed } });
                      }
                    }}
                  />
                </td>
                <td className="px-3 py-2">
                  {row.photos.length === 0 ? (
                    <span className="text-muted text-xs">–</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {row.photos.map((photoId, idx) => (
                        <FindingPhotoThumb
                          key={photoId}
                          photoId={photoId}
                          alt={`Foto defect ${row.defectName || 'temuan'} ${idx + 1}`}
                        />
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <label htmlFor="findings-page-size" className="text-muted">
            Tampilkan
          </label>
          <select
            id="findings-page-size"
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
            {meta
              ? meta.total === 0
                ? '0 temuan'
                : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, meta.total)} dari ${meta.total} temuan`
              : 'Memuat data…'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted">
            Halaman {page} dari {Math.max(meta?.totalPages ?? 0, 1)}
          </span>
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Sebelumnya
          </Button>
          <Button
            variant="outline"
            disabled={!meta || page >= meta.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </section>
  );
}
