import {
  type AdminCellDetailDto,
  type AdminFindingRowDto,
  MAX_PHOTOS_PER_FINDING,
  type PaginationMeta,
  PHOTO_MIME_TYPES,
} from '@rqc/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Button } from '@/components/ui/button';
import { CameraIcon, CloseIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { shrinkImage } from '@/features/workload/shrink-image';
import { apiRequest, apiUrl, errorMessage } from '@/lib/api-client';

import { exportUrl, type Params } from './admin-api';
import { AdminActionButton, ModalCloseButton } from './admin-ui';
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
  const me = useMe();
  const canEdit = me.data?.role !== 'SPV';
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
  const [modal, setModal] = useState<{ mode: 'view' | 'edit'; row: AdminFindingRowDto } | null>(
    null,
  );
  const [editDefect, setEditDefect] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<AdminFindingRowDto | null>(null);
  const pageCheckboxRef = useRef<HTMLInputElement>(null);

  const openModal = (mode: 'view' | 'edit', row: AdminFindingRowDto) => {
    setEditDefect(row.defectName);
    setEditQty(row.qty === null ? '' : String(row.qty));
    setEditNotes(row.improvementNotes ?? '');
    setModal({ mode, row });
  };

  useEffect(() => {
    if (!modal && !confirmDelete) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal(null);
        setConfirmDelete(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, confirmDelete]);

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
    mutationFn: ({
      id,
      change,
    }: {
      id: string;
      change: { defectName?: string; qty?: number | null; improvementNotes?: string };
    }) =>
      apiRequest(`/admin/findings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(change),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'findings'] });
      setNotice('Data defect diperbarui.');
      setModal(null);
    },
  });

  const removeOne = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/admin/findings/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: async (_res, deletedId) => {
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(deletedId);
        return next;
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'findings'] });
      setNotice('Temuan defect berhasil dihapus.');
    },
  });

  const syncModalPhotos = (detail: AdminCellDetailDto, findingId: string) => {
    const updated = detail.items.flatMap((i) => i.findings).find((f) => f.id === findingId);
    if (!updated) return;
    setModal((current) =>
      current && current.row.id === findingId
        ? {
            ...current,
            row: {
              ...current.row,
              photos: updated.photos,
              improvementPhotos: updated.improvementPhotos ?? [],
            },
          }
        : current,
    );
  };

  const uploadPhoto = useMutation({
    mutationFn: async ({
      findingId,
      kind,
      file,
    }: {
      findingId: string;
      kind: 'FINDING' | 'IMPROVEMENT';
      file: File;
    }) => {
      const form = new FormData();
      form.set('photo', await shrinkImage(file));
      return (
        await apiRequest<AdminCellDetailDto>(`/admin/findings/${findingId}/photos?kind=${kind}`, {
          method: 'POST',
          body: form,
        })
      ).data;
    },
    onSuccess: async (detail, { findingId }) => {
      syncModalPhotos(detail, findingId);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'findings'] });
    },
  });

  const deletePhoto = useMutation({
    mutationFn: async ({ photoId }: { findingId: string; photoId: string }) =>
      (await apiRequest<AdminCellDetailDto>(`/admin/photos/${photoId}`, { method: 'DELETE' })).data,
    onSuccess: async (detail, { findingId }) => {
      syncModalPhotos(detail, findingId);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'findings'] });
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
  const error =
    query.error ??
    updateOne.error ??
    bulkUpdate.error ??
    removeOne.error ??
    uploadPhoto.error ??
    deletePhoto.error;
  const photoBusy = uploadPhoto.isPending || deletePhoto.isPending;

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

      {canEdit && selectedIds.size > 0 && (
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
              {canEdit && (
                <th className="w-10 px-3 py-2">
                  <input
                    ref={pageCheckboxRef}
                    type="checkbox"
                    aria-label="Pilih semua temuan pada halaman"
                    checked={allVisibleSelected}
                    onChange={toggleAll}
                  />
                </th>
              )}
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
              <th className="min-w-52 px-3 py-2 font-semibold whitespace-nowrap">
                Keterangan Improvement
              </th>
              <th className="px-3 py-2 font-semibold whitespace-nowrap">Photo Improvement</th>
              <th className="px-3 py-2 font-semibold whitespace-nowrap">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {query.isPending && (
              <tr>
                <td colSpan={canEdit ? 11 : 10} className="text-muted px-3 py-4">
                  Memuat…
                </td>
              </tr>
            )}
            {!query.isPending && rows.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 11 : 10} className="text-muted px-3 py-4">
                  Tidak ada temuan defect.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id} className={selectedIds.has(row.id) ? 'bg-accent-soft/50' : undefined}>
                {canEdit && (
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
                )}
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
                  {canEdit ? (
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
                  ) : (
                    <span className="font-medium">{row.defectName || '–'}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {canEdit ? (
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
                  ) : (
                    <span>{row.qty ?? '–'}</span>
                  )}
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
                <td className="px-3 py-2">
                  {canEdit ? (
                    <input
                      aria-label={`Keterangan Improvement ${row.id}`}
                      defaultValue={row.improvementNotes ?? ''}
                      key={`${row.id}-${row.improvementNotes ?? ''}`}
                      placeholder="Keterangan perbaikan…"
                      maxLength={1000}
                      className={inputClass}
                      onBlur={(event) => {
                        const next = event.target.value.trim();
                        if (next !== (row.improvementNotes ?? '')) {
                          updateOne.mutate({ id: row.id, change: { improvementNotes: next } });
                        }
                      }}
                    />
                  ) : (
                    <span className="text-xs">{row.improvementNotes || '–'}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {(row.improvementPhotos ?? []).length === 0 ? (
                    <span className="text-muted text-xs">–</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {(row.improvementPhotos ?? []).map((photoId, idx) => (
                        <FindingPhotoThumb
                          key={photoId}
                          photoId={photoId}
                          alt={`Foto improvement ${row.defectName || 'temuan'} ${idx + 1}`}
                        />
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <div className="flex gap-1.5">
                    <AdminActionButton onClick={() => openModal('view', row)}>
                      Lihat
                    </AdminActionButton>
                    {canEdit && (
                      <>
                        <AdminActionButton onClick={() => openModal('edit', row)}>
                          Edit
                        </AdminActionButton>
                        <AdminActionButton
                          tone="danger"
                          disabled={removeOne.isPending}
                          onClick={() => setConfirmDelete(row)}
                        >
                          Hapus
                        </AdminActionButton>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={modal.mode === 'view' ? 'Lihat Temuan Defect' : 'Edit Temuan Defect'}
            onClick={(event) => {
              if (event.target === event.currentTarget) setModal(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="border-line bg-surface max-h-[90dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl border p-5 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">
                    {modal.mode === 'view' ? 'Detail Temuan Defect' : 'Edit Temuan Defect'}
                  </h3>
                  <p className="text-muted text-sm">
                    {modal.row.date} · {modal.row.factory} · {modal.row.cell} · {modal.row.rqc} (
                    {modal.row.nik})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {modal.mode === 'view' ? (
                    canEdit ? <Button onClick={() => openModal('edit', modal.row)}>Edit</Button> : null
                  ) : (
                    <Button variant="outline" onClick={() => openModal('view', modal.row)}>
                      Lihat
                    </Button>
                  )}
                  <ModalCloseButton onClick={() => setModal(null)} />
                </div>
              </div>

              <div className="border-line bg-canvas rounded-lg border p-3 text-xs">
                <p className="text-muted">
                  {modal.row.area}
                  {modal.row.process ? ` · ${modal.row.process}` : ''}
                </p>
                <p className="mt-1 font-medium">{modal.row.title}</p>
              </div>

              {modal.mode === 'view' ? (
                <div className="space-y-3 text-sm">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-muted text-xs font-semibold">Defect Name</p>
                      <p className="mt-0.5 font-medium">{modal.row.defectName || '–'}</p>
                    </div>
                    <div>
                      <p className="text-muted text-xs font-semibold">Qty</p>
                      <p className="mt-0.5 font-medium">{modal.row.qty ?? '–'}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-muted text-xs font-semibold">Keterangan Improvement</p>
                    <p className="mt-0.5">{modal.row.improvementNotes || '–'}</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-muted mb-1 text-xs font-semibold">Photo Defect</p>
                      {modal.row.photos.length === 0 ? (
                        <span className="text-muted text-xs">–</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {modal.row.photos.map((photoId, idx) => (
                            <FindingPhotoThumb
                              key={photoId}
                              photoId={photoId}
                              alt={`Foto defect ${idx + 1}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="text-muted mb-1 text-xs font-semibold">Photo Improvement</p>
                      {(modal.row.improvementPhotos ?? []).length === 0 ? (
                        <span className="text-muted text-xs">–</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {(modal.row.improvementPhotos ?? []).map((photoId, idx) => (
                            <FindingPhotoThumb
                              key={photoId}
                              photoId={photoId}
                              alt={`Foto improvement ${idx + 1}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <form
                  className="space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const trimmed = editQty.trim();
                    const parsed = trimmed === '' ? null : Number.parseInt(trimmed, 10);
                    if (trimmed !== '' && (!Number.isFinite(parsed) || (parsed ?? 0) < 1)) return;
                    updateOne.mutate({
                      id: modal.row.id,
                      change: {
                        defectName: editDefect,
                        qty: parsed,
                        improvementNotes: editNotes.trim(),
                      },
                    });
                  }}
                >
                  <div>
                    <span className={labelClass}>Defect Name</span>
                    <AdminDefectDropdown
                      ariaLabel="Edit Defect Name"
                      value={editDefect}
                      onSelect={setEditDefect}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-finding-qty" className={labelClass}>
                      Qty
                    </label>
                    <input
                      id="edit-finding-qty"
                      type="number"
                      min={1}
                      max={100000}
                      className={inputClass}
                      value={editQty}
                      onChange={(e) => setEditQty(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-finding-notes" className={labelClass}>
                      Keterangan Improvement / Perbaikan
                    </label>
                    <textarea
                      id="edit-finding-notes"
                      rows={3}
                      maxLength={1000}
                      className={inputClass}
                      placeholder="Jelaskan tindakan improvement / perbaikan"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-muted mb-1 text-xs font-semibold">Photo Defect</p>
                      <ul className="flex flex-wrap gap-2">
                        {modal.row.photos.map((photoId, idx) => (
                          <li key={photoId} className="relative">
                            <FindingPhotoThumb
                              photoId={photoId}
                              alt={`Foto defect ${idx + 1}`}
                            />
                            <button
                              type="button"
                              aria-label={`Hapus foto defect ${idx + 1}`}
                              disabled={photoBusy}
                              onClick={() =>
                                deletePhoto.mutate({ findingId: modal.row.id, photoId })
                              }
                              className="bg-ink absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full text-white"
                            >
                              <CloseIcon className="size-3.5" />
                            </button>
                          </li>
                        ))}
                        {modal.row.photos.length < MAX_PHOTOS_PER_FINDING && (
                          <li>
                            <label className="border-accent/50 text-accent flex size-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border-2 border-dashed text-center text-[10px] font-semibold">
                              <CameraIcon className="size-4" />
                              {photoBusy ? '…' : 'Upload'}
                              <input
                                type="file"
                                accept={PHOTO_MIME_TYPES.join(',')}
                                className="sr-only"
                                disabled={photoBusy}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) {
                                    uploadPhoto.mutate({
                                      findingId: modal.row.id,
                                      kind: 'FINDING',
                                      file,
                                    });
                                  }
                                }}
                              />
                            </label>
                          </li>
                        )}
                      </ul>
                    </div>
                    <div>
                      <p className="text-muted mb-1 text-xs font-semibold">Photo Improvement</p>
                      <ul className="flex flex-wrap gap-2">
                        {(modal.row.improvementPhotos ?? []).map((photoId, idx) => (
                          <li key={photoId} className="relative">
                            <FindingPhotoThumb
                              photoId={photoId}
                              alt={`Foto improvement ${idx + 1}`}
                            />
                            <button
                              type="button"
                              aria-label={`Hapus foto improvement ${idx + 1}`}
                              disabled={photoBusy}
                              onClick={() =>
                                deletePhoto.mutate({ findingId: modal.row.id, photoId })
                              }
                              className="bg-ink absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full text-white"
                            >
                              <CloseIcon className="size-3.5" />
                            </button>
                          </li>
                        ))}
                        {(modal.row.improvementPhotos ?? []).length < MAX_PHOTOS_PER_FINDING && (
                          <li>
                            <label className="border-accent/50 text-accent flex size-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border-2 border-dashed text-center text-[10px] font-semibold">
                              <CameraIcon className="size-4" />
                              {photoBusy ? '…' : 'Upload'}
                              <input
                                type="file"
                                accept={PHOTO_MIME_TYPES.join(',')}
                                className="sr-only"
                                disabled={photoBusy}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) {
                                    uploadPhoto.mutate({
                                      findingId: modal.row.id,
                                      kind: 'IMPROVEMENT',
                                      file,
                                    });
                                  }
                                }}
                              />
                            </label>
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                  {(uploadPhoto.error || deletePhoto.error) && (
                    <p role="alert" className="text-fail text-xs">
                      {errorMessage(uploadPhoto.error ?? deletePhoto.error)}
                    </p>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setModal(null)}>
                      Batal
                    </Button>
                    <Button type="submit" disabled={updateOne.isPending}>
                      {updateOne.isPending ? 'Menyimpan…' : 'Simpan'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>,
          document.body,
        )}

      {confirmDelete &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi hapus temuan defect"
            onClick={(event) => {
              if (event.target === event.currentTarget) setConfirmDelete(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="border-line bg-surface w-full max-w-md space-y-4 rounded-xl border p-5 shadow-xl">
              <p className="text-sm font-medium">
                Hapus temuan defect{' '}
                <strong>{confirmDelete.defectName || '(tanpa nama)'}</strong> ({confirmDelete.date}
                )?
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setConfirmDelete(null)}>
                  Batal
                </Button>
                <Button
                  className="bg-fail hover:bg-fail/90 text-white"
                  disabled={removeOne.isPending}
                  onClick={() => {
                    const target = confirmDelete;
                    setConfirmDelete(null);
                    removeOne.mutate(target.id);
                  }}
                >
                  Hapus
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}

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
