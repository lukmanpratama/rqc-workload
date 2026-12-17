import type {
  DashboardCounts,
  DashboardChecklistOccurrenceDto,
  DashboardChecklistSummaryDto,
  DashboardProcessDetailDto,
  DashboardContributionDto,
} from '@rqc/shared';
import { useState } from 'react';
import { Link } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { useMe } from '@/features/auth/use-auth';
import { apiUrl, errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import {
  type DashboardFilters,
  useDashboardChecklists,
  useDashboardChecklistItems,
  useOverview,
} from './dashboard-api';

type Result = 'OK' | 'NOT_OK';
type Drilldown =
  | { kind: 'result'; value: Result }
  | { kind: 'factory' | 'area'; value: string }
  | {
      kind: 'defect';
      value: string;
      parent?: { kind: 'factory' | 'area'; value: string };
    }
  | null;

const pct = (value: number) => `${value.toFixed(1)}%`;
const countOf = (counts: DashboardCounts, result: Result) =>
  result === 'OK' ? counts.ok : counts.notOk;
const pctOf = (counts: DashboardCounts, result: Result) =>
  result === 'OK' ? counts.okPct : counts.notOkPct;

const THEME = {
  OK: {
    label: 'OK',
    ring: 'border-ok text-ok',
    soft: 'bg-ok-soft',
    text: 'text-ok',
  },
  NOT_OK: {
    label: 'NOT OK',
    ring: 'border-fail text-fail',
    soft: 'bg-fail-soft',
    text: 'text-fail',
  },
} as const;

function SummaryCard({
  result,
  counts,
  active,
  onClick,
}: {
  result: Result;
  counts: DashboardCounts;
  active: boolean;
  onClick: () => void;
}) {
  const theme = THEME[result];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'bg-surface rounded-xl border-2 p-4 text-left',
        theme.ring,
        active && theme.soft,
      )}
    >
      <p className="text-sm font-bold">{theme.label}</p>
      <p className="mt-1 text-3xl font-bold">{pct(pctOf(counts, result))}</p>
      <p className="text-ink mt-1 text-sm">{countOf(counts, result)} checklist</p>
      <p className="mt-1 text-xs">Klik untuk detail →</p>
    </button>
  );
}

function DistributionChart({
  title,
  rows,
  selected,
  onSelect,
}: {
  title: string;
  rows: DashboardContributionDto[];
  selected: string;
  onSelect: (name: string) => void;
}) {
  const colors = ['#2679f9', '#1fa58a', '#f4bd35', '#8365e8', '#e36b48', '#6583a6'];
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const segments = rows.reduce<
    (DashboardContributionDto & { color: string; start: number; end: number })[]
  >((current, row, index) => {
    const start = current.at(-1)?.end ?? 0;
    const end = total ? start + (row.count / total) * 100 : 0;
    return [
      ...current,
      { ...row, color: colors[index % colors.length]!, start, end },
    ];
  }, []);
  const gradient = total
    ? segments.map((row) => `${row.color} ${row.start}% ${row.end}%`).join(', ')
    : 'var(--color-line) 0% 100%';
  const titleIcon =
    title === 'Top Factory' ? (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
        <path d="M3 21V8l6 3V7l6 4V3h6v18H3Zm2-2h2v-2H5v2Zm0-4h2v-2H5v2Zm5 4h2v-2h-2v2Zm0-4h2v-2h-2v2Zm5 4h2v-2h-2v2Zm0-4h2v-2h-2v2Zm1-8h2V5h-2v2Zm0 4h2V9h-2v2Z" />
      </svg>
    ) : (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
        <path d="M12 2a8 8 0 0 0-8 8c0 5.5 8 12 8 12s8-6.5 8-12a8 8 0 0 0-8-8Zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" />
      </svg>
    );

  return (
    <section className="border-line bg-surface rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <span className="text-accent">{titleIcon}</span>
        <h3 className="mr-auto text-sm font-bold">{title}</h3>
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="text-accent size-4 fill-current"
        >
          <path d="M3 4h18l-7 8v6l-4 2v-8L3 4Z" />
        </svg>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted mt-2 text-sm">Belum ada data.</p>
      ) : (
        <div className="mt-2 flex min-w-0 items-center gap-3">
          <div
            role="img"
            aria-label={`${total} checklist input, kontribusi kategori total 100%`}
            className="flex size-20 shrink-0 items-center justify-center rounded-full"
            style={{ background: `conic-gradient(${gradient})` }}
          >
            <span className="bg-surface flex size-14 flex-col items-center justify-center rounded-full text-center">
              <strong className="text-ink text-sm">{total ? '100%' : '0%'}</strong>
              <span className="text-muted text-[10px]">Input</span>
            </span>
          </div>
          <ul className="min-w-0 flex-1 space-y-2 overflow-y-auto text-xs">
            {segments.map((row) => (
              <li key={row.name}>
                <button
                  type="button"
                  aria-pressed={selected === row.name}
                  onClick={() => onSelect(row.name)}
                  className={cn('flex w-full items-center gap-2 rounded-md p-1 text-left', selected === row.name && 'bg-accent-soft')}
                >
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: row.color }} />
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <span className="shrink-0 font-semibold">
                    {pct(row.percentage)} ({row.count})
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-muted mt-2 text-[10px]">
        Persentase kontribusi input checklist per {title === 'Top Factory' ? 'Factory' : 'Area'}.
      </p>
    </section>
  );
}

interface TopDefectRow {
  name: string;
  qty: number;
  checklistCount: number;
  rate: number;
}

function TopDefectChart({
  processes,
  activeDefect,
  onShowDetail,
}: {
  processes: DashboardProcessDetailDto[];
  activeDefect: string;
  onShowDetail: (name: string) => void;
}) {
  const [selectedName, setSelectedName] = useState('');
  const checking = processes.reduce((sum, process) => sum + process.total, 0);
  const defectMap = new Map<string, { qty: number; checklistCount: number }>();
  for (const process of processes) {
    for (const defect of process.defects) {
      const current = defectMap.get(defect.name) ?? { qty: 0, checklistCount: 0 };
      current.qty += defect.qty;
      current.checklistCount += defect.checklistCount;
      defectMap.set(defect.name, current);
    }
  }
  const rows: TopDefectRow[] = [...defectMap.entries()]
    .map(([name, defect]) => ({
      name,
      ...defect,
      rate: checking ? (defect.qty / checking) * 100 : 0,
    }))
    .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name))
    .slice(0, 5);
  const selected = rows.find((row) => row.name === (activeDefect || selectedName)) ?? rows[0];
  const maxQty = Math.max(1, ...rows.map((row) => row.qty));

  return (
    <section className="border-line bg-surface rounded-xl border p-3">
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="text-accent size-5 fill-current">
          <path d="M12 2 1 21h22L12 2Zm1 15h-2v-2h2v2Zm0-4h-2v-4h2v4Z" />
        </svg>
        <h2 className="mr-auto text-base font-bold">Top Defect</h2>
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="text-accent size-4 fill-current"
        >
          <path d="M3 4h18l-7 8v6l-4 2v-8L3 4Z" />
        </svg>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted mt-3 text-sm">Belum ada defect yang ditemukan.</p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
          <ol className="space-y-1">
            {rows.map((row) => (
              <li key={row.name}>
                <button
                  type="button"
                  aria-pressed={selected?.name === row.name}
                  onClick={() => setSelectedName(row.name)}
                  className={cn(
                    'grid w-full grid-cols-[7rem_minmax(0,1fr)_3rem] items-center gap-2 rounded-md p-1 text-left text-xs',
                    selected?.name === row.name ? 'bg-accent-soft' : 'hover:bg-canvas',
                  )}
                >
                  <span className="truncate">{row.name}</span>
                  <span className="bg-canvas h-2 overflow-hidden rounded-full">
                    <span
                      className="bg-accent block h-full rounded-full"
                      style={{ width: `${(row.qty / maxQty) * 100}%` }}
                    />
                  </span>
                  <span className="text-right font-semibold">{pct(row.rate)}</span>
                </button>
              </li>
            ))}
          </ol>
          {selected && (
            <aside className="bg-accent-soft rounded-xl p-3 text-sm">
              <h3 className="text-accent text-xs font-semibold">ⓘ Detail Defect</h3>
              <p className="mt-2 font-bold">{selected.name}</p>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 text-xs">
                <dt>Qty Defect</dt>
                <dd className="font-semibold">{selected.qty}</dd>
                <dt>Qty Checking</dt>
                <dd className="font-semibold">{checking}</dd>
                <dt>Defect Rate</dt>
                <dd className="font-semibold">{pct(selected.rate)}</dd>
              </dl>
              <button
                type="button"
                onClick={() => onShowDetail(selected.name)}
                className="border-accent text-accent mt-3 w-full rounded-full border px-3 py-1.5 text-xs font-semibold"
              >
                Lihat Detail →
              </button>
            </aside>
          )}
        </div>
      )}
    </section>
  );
}

function ChecklistOccurrenceRow({ item }: { item: DashboardChecklistOccurrenceDto }) {
  const status =
    item.result === 'NOT_OK'
      ? 'NOT OK'
      : item.result === null
        ? 'Belum diisi'
        : item.result;
  const statusStyle =
    item.result === 'OK'
      ? 'bg-ok-soft text-ok'
      : item.result === 'NOT_OK'
        ? 'bg-fail-soft text-fail'
        : 'bg-canvas text-muted';

  return (
    <li className="border-line border-b py-3 last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold">
            {item.date} · {item.time} · {item.factory} · {item.cell}
          </p>
          <p className="text-muted mt-0.5 text-xs">
            {item.rqc} ({item.nik})
          </p>
          {item.remarks && <p className="text-muted mt-1 text-xs">{item.remarks}</p>}
        </div>
        <span className={cn('rounded-full px-2 py-1 text-xs font-semibold', statusStyle)}>
          {status}
        </span>
      </div>
      {item.result === 'NOT_OK' && (
        <div className="bg-fail-soft mt-2 rounded-lg p-2">
          {item.photos.length > 0 && (
            <ul aria-label="Foto checklist" className="mb-2 flex flex-wrap gap-2">
              {item.photos.map((photo, index) => (
                <li key={photo.id}>
                  <a
                    href={apiUrl(`/dashboard/photos/${photo.id}`)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={apiUrl(`/dashboard/photos/${photo.id}`)}
                      alt={`Foto checklist ke-${index + 1}`}
                      className="border-line size-16 rounded-md border object-cover"
                    />
                  </a>
                </li>
              ))}
            </ul>
          )}
          <p className="text-fail text-xs font-bold">Defect</p>
          {item.defects.length === 0 ? (
            <p className="text-muted mt-1 text-xs">Tidak ada detail defect.</p>
          ) : (
            <ul className="mt-1 space-y-2">
              {item.defects.map((defect) => (
                <li key={defect.id} className="text-xs">
                  <p className="font-semibold">
                    {defect.name} · Qty defect: {defect.qty ?? '—'}
                  </p>
                  {defect.photos.length > 0 ? (
                    <ul className="mt-1 flex flex-wrap gap-2">
                      {defect.photos.map((photo, index) => (
                        <li key={photo.id}>
                          <a
                            href={apiUrl(`/dashboard/photos/${photo.id}`)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <img
                              src={apiUrl(`/dashboard/photos/${photo.id}`)}
                              alt={`Foto defect ${defect.name}, ke-${index + 1}`}
                              className="border-line size-16 rounded-md border object-cover"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted mt-1">Tidak ada foto defect.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function ChecklistGroup({
  row,
  filters,
  result,
  defect,
}: {
  row: DashboardChecklistSummaryDto;
  filters: DashboardFilters;
  result: Result | undefined;
  defect: string | undefined;
}) {
  const [expanded, setExpanded] = useState(false);
  const detail = useDashboardChecklistItems(
    filters,
    { area: row.area, process: row.process, title: row.title },
    result,
    defect,
    expanded,
  );

  return (
    <li className="border-line bg-surface overflow-hidden rounded-xl border">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
        className="w-full p-3 text-left"
      >
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{row.title}</span>
            <span className="text-muted mt-0.5 block text-xs">
              {row.area} · {row.process}
            </span>
          </span>
          <span className="text-muted text-xs">{expanded ? 'Tutup ▲' : 'Lihat detail ▼'}</span>
        </span>
        <span className="mt-2 flex flex-wrap gap-2">
          <span className="bg-ok-soft text-ok rounded-full px-2 py-1 text-xs font-semibold">
            OK {row.ok}
          </span>
          <span className="bg-fail-soft text-fail rounded-full px-2 py-1 text-xs font-semibold">
            NOT OK {row.notOk}
          </span>
          <span className="bg-canvas text-muted rounded-full px-2 py-1 text-xs font-semibold">
            NA {row.na}
          </span>
          {row.pending > 0 && (
            <span className="bg-canvas text-muted rounded-full px-2 py-1 text-xs font-semibold">
              Belum diisi {row.pending}
            </span>
          )}
        </span>
      </button>
      {expanded && (
        <div className="border-line border-t px-3 pb-3">
          {detail.isPending && <p className="text-muted py-3 text-sm">Memuat detail…</p>}
          {detail.error && (
            <p role="alert" className="text-fail py-3 text-sm">
              {errorMessage(detail.error)}
            </p>
          )}
          {detail.data && (
            <ul>
              {detail.data.map((item) => (
                <ChecklistOccurrenceRow key={item.id} item={item} />
              ))}
            </ul>
          )}
          {detail.data?.length === 0 && (
            <p className="text-muted py-3 text-sm">Tidak ada checklist pada filter ini.</p>
          )}
        </div>
      )}
    </li>
  );
}

function ChecklistList({
  filters,
  drilldown,
  onClear,
}: {
  filters: DashboardFilters;
  drilldown: Exclude<Drilldown, null>;
  onClear: () => void;
}) {
  const result = drilldown.kind === 'result' ? drilldown.value : undefined;
  const defect = drilldown.kind === 'defect' ? drilldown.value : undefined;
  const checklists = useDashboardChecklists(filters, result, defect);
  const scope =
    drilldown.kind === 'result'
      ? `Process ${drilldown.value === 'OK' ? 'OK' : 'NOT OK'}`
      : drilldown.kind === 'defect'
        ? `Defect ${drilldown.value}`
        : `${drilldown.kind === 'factory' ? 'Factory' : 'Area'} ${drilldown.value}`;

  return (
    <section className="space-y-3">
      <div className="flex items-center">
        <div className="mr-auto">
        <h2 className="text-lg font-bold">Detail Checklist</h2>
        <p className="text-muted text-xs">{scope}</p>
        </div>
        <button type="button" className="text-accent text-sm font-semibold" onClick={onClear}>
          Hapus filter
        </button>
      </div>
      {checklists.isPending && <p className="text-muted">Memuat checklist…</p>}
      {checklists.error && (
        <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
          {errorMessage(checklists.error)}
        </p>
      )}
      {checklists.data && checklists.data.length === 0 && (
        <p className="text-muted text-sm">Belum ada checklist untuk filter ini.</p>
      )}
      {checklists.data && checklists.data.length > 0 && (
        <ul className="space-y-2">
          {checklists.data.map((row) => (
            <ChecklistGroup key={`${row.area}-${row.process}-${row.title}`} row={row} filters={filters} result={result} defect={defect} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function DashboardViewPage() {
  const me = useMe();
  const [filters, setFilters] = useState<DashboardFilters>({
    from: '',
    to: '',
    factory: '',
    area: '',
    cell: '',
    rqc: '',
  });
  const [drilldown, setDrilldown] = useState<Drilldown>(null);
  const overview = useOverview(filters);
  const data = overview.data;

  const selectResult = (value: Result) => {
    if (drilldown?.kind === 'result' && drilldown.value === value) {
      setDrilldown(null);
      return;
    }
    setFilters({ ...filters, factory: '', area: '' });
    setDrilldown({ kind: 'result', value });
  };

  const selectFactory = (factory: string) => {
    const selected = filters.factory === factory ? '' : factory;
    setFilters({ ...filters, factory: selected, area: '' });
    setDrilldown(selected ? { kind: 'factory', value: selected } : null);
  };

  const selectArea = (area: string) => {
    const selected = filters.area === area ? '' : area;
    setFilters({ ...filters, factory: '', area: selected });
    setDrilldown(selected ? { kind: 'area', value: selected } : null);
  };

  const selectDefect = (defect: string) =>
    setDrilldown({
      kind: 'defect',
      value: defect,
      ...(drilldown?.kind === 'factory' || drilldown?.kind === 'area'
        ? { parent: { kind: drilldown.kind, value: drilldown.value } }
        : {}),
    });

  const clearDrilldown = () => {
    if (drilldown?.kind === 'factory') setFilters({ ...filters, factory: '' });
    if (drilldown?.kind === 'area') setFilters({ ...filters, area: '' });
    if (drilldown?.kind === 'defect' && drilldown.parent?.kind === 'factory') {
      setFilters({ ...filters, factory: '' });
    }
    if (drilldown?.kind === 'defect' && drilldown.parent?.kind === 'area') {
      setFilters({ ...filters, area: '' });
    }
    setDrilldown(null);
  };

  return (
    <>
      <header className="bg-brand pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-4 pb-3">
          <h1 className="mr-auto text-xl font-bold">Dashboard OK / Not OK</h1>
          {me.data?.role === 'ADMIN' ? (
            <Link to="/admin" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
              Kembali ke Admin Dashboard
            </Link>
          ) : me.data?.role === 'RQC' ? (
            <Link to="/" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
              Kembali ke RQC Checklist
            </Link>
          ) : !me.data ? (
            <Link to="/login" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
              Masuk
            </Link>
          ) : null}
        </div>
      </header>

      <main className="bg-canvas relative mx-auto -mt-3 min-h-dvh max-w-3xl space-y-4 rounded-t-2xl px-4 pt-5 pb-16">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="from" className={labelClass}>
              Dari
            </label>
            <input
              id="from"
              type="date"
              className={inputClass}
              value={filters.from || data?.from || ''}
              max={filters.to || data?.to}
              onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            />
          </div>
          <div>
            <label htmlFor="to" className={labelClass}>
              Sampai
            </label>
            <input
              id="to"
              type="date"
              className={inputClass}
              value={filters.to || data?.to || ''}
              min={filters.from || data?.from}
              onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            />
          </div>
          <div>
            <label htmlFor="factory" className={labelClass}>
              Factory
            </label>
            <select
              id="factory"
              className={inputClass}
              value={filters.factory}
              onChange={(event) => {
                const factory = event.target.value;
                setFilters({ ...filters, factory, area: '' });
                setDrilldown(factory ? { kind: 'factory', value: factory } : null);
              }}
            >
              <option value="">Semua Factory</option>
              {data?.factories.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cell" className={labelClass}>
              Cell
            </label>
            <select
              id="cell"
              className={inputClass}
              value={filters.cell}
              onChange={(event) => setFilters({ ...filters, cell: event.target.value })}
            >
              <option value="">Semua Cell</option>
              {data?.cellOptions.map((number) => (
                <option key={number} value={number}>
                  {`Cell ${String(number).padStart(2, '0')}`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="area" className={labelClass}>
              Area
            </label>
            <select
              id="area"
              className={inputClass}
              value={filters.area}
              onChange={(event) => {
                const area = event.target.value;
                setFilters({ ...filters, factory: '', area });
                setDrilldown(area ? { kind: 'area', value: area } : null);
              }}
            >
              <option value="">Semua Area</option>
              {data?.areas.map(({ name }) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label htmlFor="rqc" className={labelClass}>
              Nama RQC
            </label>
            <select
              id="rqc"
              className={inputClass}
              value={filters.rqc}
              onChange={(event) => setFilters({ ...filters, rqc: event.target.value })}
            >
              <option value="">Semua RQC</option>
              {data?.rqcOptions.map((rqc) => (
                <option key={rqc.nik} value={rqc.nik}>
                  {rqc.name} ({rqc.nik})
                </option>
              ))}
            </select>
          </div>
        </div>

        {overview.error && (
          <p role="alert" className="bg-fail-soft text-fail rounded-lg px-3 py-2 text-sm">
            {errorMessage(overview.error)}
          </p>
        )}
        {overview.isPending && <p className="text-muted">Memuat…</p>}

        {data && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <SummaryCard
                result="OK"
                counts={data.summary}
                active={drilldown?.kind === 'result' && drilldown.value === 'OK'}
                onClick={() => selectResult('OK')}
              />
              <SummaryCard
                result="NOT_OK"
                counts={data.summary}
                active={drilldown?.kind === 'result' && drilldown.value === 'NOT_OK'}
                onClick={() => selectResult('NOT_OK')}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <DistributionChart
                title="Top Factory"
                rows={data.factoryContributions}
                selected={drilldown?.kind === 'factory' ? drilldown.value : ''}
                onSelect={selectFactory}
              />
              <DistributionChart
                title="Top Area"
                rows={data.areaContributions}
                selected={drilldown?.kind === 'area' ? drilldown.value : ''}
                onSelect={selectArea}
              />
            </div>

            <TopDefectChart
              processes={data.processDetails}
              activeDefect={drilldown?.kind === 'defect' ? drilldown.value : ''}
              onShowDetail={selectDefect}
            />

            {drilldown ? (
              <ChecklistList filters={filters} drilldown={drilldown} onClear={clearDrilldown} />
            ) : (
              <p className="text-muted text-sm">
                Pilih KPI, Factory, atau Area untuk melihat Detail Checklist.
              </p>
            )}

            <details className="text-muted text-xs">
              <summary className="cursor-pointer">Rumus perhitungan</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>
                  Kontribusi input = total checklist input kategori / total checklist input × 100%.
                </li>
                <li>
                  Kontribusi Factory dihitung dari jumlah Cell checklist terkirim; Area dihitung dari
                  jumlah point checklist yang diinput.
                </li>
                <li>OK % = OK / (OK + Not OK) × 100%</li>
                <li>Not OK % = Not OK / (OK + Not OK) × 100%</li>
                <li>Qty Checking mengikuti jumlah point checklist yang dinilai.</li>
                <li>Hanya Cell yang sudah dikirim; point NA tidak dihitung.</li>
              </ul>
            </details>
          </>
        )}
      </main>
    </>
  );
}
