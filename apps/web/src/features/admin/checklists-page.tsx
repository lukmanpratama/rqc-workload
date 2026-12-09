import type { AdminCellDetailDto, AdminCellRowDto, AdminItemDto } from '@rqc/shared';
import { useState } from 'react';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api-client';

import {
  adminApi,
  exportUrl,
  type Params,
  useAdminDetail,
  useAdminMutation,
  useAdminPage,
} from './admin-api';

const RESULTS = [
  { value: '', label: 'Belum dipilih' },
  { value: 'OK', label: 'OK' },
  { value: 'NOT_OK', label: 'NOT OK' },
  { value: 'NA', label: 'NA' },
];

function ItemEditor({ item, onSave }: { item: AdminItemDto; onSave: (change: object) => void }) {
  const [remarks, setRemarks] = useState(item.remarks);
  const canHaveRemarks = item.type !== 'VALIDATION' && item.result === 'NOT_OK';

  return (
    <li className="border-line space-y-2 border-b py-3 last:border-b-0">
      <p className="text-sm">
        <span className="text-muted">
          {item.startTime}–{item.endTime} · {item.area} · {item.process || '–'} · No {item.number}
          {item.type === 'VALIDATION' && ` · Validasi (${item.findingCount} defect)`}
        </span>
        <span className="mt-1 block font-semibold">{item.title}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Hasil: ${item.title}`}
          className={`${inputClass} max-w-40`}
          value={item.result ?? ''}
          onChange={(event) => onSave({ result: event.target.value || null })}
        >
          {RESULTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {canHaveRemarks && (
          <input
            aria-label={`Remarks: ${item.title}`}
            className={`${inputClass} min-w-48 flex-1`}
            placeholder="Remarks"
            maxLength={1000}
            value={remarks}
            onChange={(event) => setRemarks(event.target.value)}
            onBlur={() => remarks !== item.remarks && onSave({ remarks })}
          />
        )}
      </div>
    </li>
  );
}

function CellDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useAdminDetail<AdminCellDetailDto>('cells', id);
  const changeItem = useAdminMutation(({ itemId, change }: { itemId: string; change: object }) =>
    adminApi.update('items', itemId, change),
  );
  const reopen = useAdminMutation(() => adminApi.update('cells', id, { reopen: true }));
  const removeCell = useAdminMutation(() => adminApi.remove('cells', id));
  const removeChecklist = useAdminMutation((checklistId: string) =>
    adminApi.remove('checklists', checklistId),
  );
  const error = detail.error ?? changeItem.error ?? reopen.error ?? removeCell.error;

  if (detail.isPending) return <p className="text-muted">Memuat…</p>;
  if (!detail.data)
    return (
      <p role="alert" className="text-fail">
        {errorMessage(detail.error)}
      </p>
    );
  const cell = detail.data;

  return (
    <div className="border-accent bg-surface space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto">
          <h3 className="text-lg font-bold">
            {cell.factory} · {cell.cell}
          </h3>
          <p className="text-muted text-sm">
            {cell.date} · {cell.nik} · {cell.rqc}
          </p>
          <p className="text-sm">
            PO {cell.poNumber || '–'} · {cell.article || '–'} · {cell.model || '–'} ·{' '}
            {cell.destination || '–'}
          </p>
          <p className="mt-1 flex gap-2 text-xs">
            <Badge tone={cell.sent ? 'ok' : 'neutral'}>{cell.sent ? 'Terkirim' : 'Draft'}</Badge>
            <Badge tone="ok">{cell.ok} OK</Badge>
            <Badge tone="fail">{cell.notOk} Not OK</Badge>
            <Badge tone="neutral">{cell.na} NA</Badge>
            {cell.pending > 0 && <Badge tone="info">{cell.pending} belum dinilai</Badge>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {cell.sent && (
            <Button variant="outline" disabled={reopen.isPending} onClick={() => reopen.mutate()}>
              Buka kembali
            </Button>
          )}
          <Button
            variant="outline"
            className="text-fail"
            onClick={() => {
              if (
                window.confirm(
                  `Hapus Cell ini beserta seluruh isi dan foto defect-nya?\n\n${cell.factory} · ${cell.cell} · ${cell.date}`,
                )
              ) {
                removeCell.mutate(undefined, { onSuccess: onClose });
              }
            }}
          >
            Hapus Cell
          </Button>
          <Button
            variant="outline"
            className="text-fail"
            onClick={() => {
              if (
                window.confirm(
                  `Hapus SELURUH checklist ${cell.rqc} tanggal ${cell.date} (semua Cell di dalamnya)?`,
                )
              ) {
                removeChecklist.mutate(cell.checklistId, { onSuccess: onClose });
              }
            }}
          >
            Hapus semua Cell hari itu
          </Button>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
          {errorMessage(error)}
        </p>
      )}
      {cell.sent && (
        <p className="text-muted text-xs">
          Cell ini sudah dikirim RQC. Perubahan admin langsung tersimpan.
        </p>
      )}

      <ul>
        {cell.items.map((item) => (
          <ItemEditor
            key={`${item.id}:${item.result}:${item.remarks}`}
            item={item}
            onSave={(change) => changeItem.mutate({ itemId: item.id, change })}
          />
        ))}
      </ul>
    </div>
  );
}

const PAGE_SIZE = 25;

export function ChecklistsPage() {
  const [filters, setFilters] = useState({ from: '', to: '', factory: '', status: 'all', q: '' });
  const [page, setPage] = useState(1);
  const [openCell, setOpenCell] = useState<string | null>(null);
  const params: Params = { ...filters, page, limit: PAGE_SIZE };
  const list = useAdminPage<AdminCellRowDto>('cells', params);
  const set = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  };
  const meta = list.data?.meta;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="mr-auto text-xl font-bold">Data Checklist</h2>
        <Button asChild variant="outline">
          <a href={exportUrl('cells-export', filters)}>Ekspor CSV</a>
        </Button>
      </div>

      <div className="border-line bg-surface grid gap-3 rounded-xl border p-3 sm:grid-cols-5">
        <div>
          <label htmlFor="f-from" className={labelClass}>
            Dari
          </label>
          <input
            id="f-from"
            type="date"
            className={inputClass}
            value={filters.from}
            onChange={(e) => set('from', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="f-to" className={labelClass}>
            Sampai
          </label>
          <input
            id="f-to"
            type="date"
            className={inputClass}
            value={filters.to}
            onChange={(e) => set('to', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="f-factory" className={labelClass}>
            Factory
          </label>
          <select
            id="f-factory"
            className={inputClass}
            value={filters.factory}
            onChange={(e) => set('factory', e.target.value)}
          >
            <option value="">Semua</option>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={`Factory ${n}`}>{`Factory ${n}`}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-status" className={labelClass}>
            Status
          </label>
          <select
            id="f-status"
            className={inputClass}
            value={filters.status}
            onChange={(e) => set('status', e.target.value)}
          >
            <option value="all">Semua</option>
            <option value="sent">Terkirim</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-q" className={labelClass}>
            NIK / nama / PO
          </label>
          <input
            id="f-q"
            type="search"
            className={inputClass}
            value={filters.q}
            onChange={(e) => set('q', e.target.value)}
          />
        </div>
      </div>

      {list.error && (
        <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
          {errorMessage(list.error)}
        </p>
      )}

      {openCell && <CellDetail key={openCell} id={openCell} onClose={() => setOpenCell(null)} />}

      <div className="border-line bg-surface overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-canvas text-muted text-xs uppercase">
            <tr>
              {[
                'Tanggal',
                'Factory · Cell',
                'NIK',
                'RQC',
                'PO',
                'OK',
                'Not OK',
                'NA',
                'Belum',
                'Status',
              ].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {list.isPending && (
              <tr>
                <td className="text-muted px-3 py-4" colSpan={10}>
                  Memuat…
                </td>
              </tr>
            )}
            {list.data?.items.length === 0 && (
              <tr>
                <td className="text-muted px-3 py-4" colSpan={10}>
                  Tidak ada data.
                </td>
              </tr>
            )}
            {list.data?.items.map((row) => (
              <tr
                key={row.id}
                className={
                  row.id === openCell ? 'bg-accent-soft' : 'hover:bg-canvas cursor-pointer'
                }
                onClick={() => setOpenCell(row.id)}
              >
                <td className="px-3 py-2 whitespace-nowrap">{row.date}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <button
                    type="button"
                    className="text-accent font-semibold"
                    onClick={() => setOpenCell(row.id)}
                  >
                    {row.factory} · {row.cell}
                  </button>
                </td>
                <td className="px-3 py-2">{row.nik}</td>
                <td className="px-3 py-2">{row.rqc}</td>
                <td className="px-3 py-2">{row.poNumber || '–'}</td>
                <td className="text-ok px-3 py-2 font-semibold">{row.ok}</td>
                <td className="text-fail px-3 py-2 font-semibold">{row.notOk}</td>
                <td className="px-3 py-2">{row.na}</td>
                <td className="px-3 py-2">{row.pending}</td>
                <td className="px-3 py-2">
                  <Badge tone={row.sent ? 'ok' : 'neutral'}>
                    {row.sent ? 'Terkirim' : 'Draft'}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">
            {meta.total} Cell · halaman {meta.page} dari {Math.max(meta.totalPages, 1)}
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
