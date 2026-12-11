import type {
  DashboardCounts,
  DashboardProcessDetailDto,
  DashboardRankDto,
} from '@rqc/shared';
import { useState } from 'react';
import { Link } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { useMe } from '@/features/auth/use-auth';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { type DashboardFilters, useOverview } from './dashboard-api';

type Result = 'OK' | 'NOT_OK';
type Drilldown =
  | { kind: 'result'; value: Result }
  | { kind: 'factory' | 'area'; value: string }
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
  resultFilter,
  selected,
  onSelect,
}: {
  title: string;
  rows: DashboardRankDto[];
  resultFilter: Result | null;
  selected: string;
  onSelect: (name: string) => void;
}) {
  const rowCount = (row: DashboardRankDto) =>
    resultFilter ? countOf(row, resultFilter) : row.total;
  const rowRate = (row: DashboardRankDto) =>
    resultFilter ? pctOf(row, resultFilter) : row.okPct;
  const visible = rows
    .filter((row) => rowCount(row) > 0)
    .sort((a, b) => rowCount(b) - rowCount(a) || a.name.localeCompare(b.name))
    .slice(0, 5);

  return (
    <section className="border-line bg-surface rounded-xl border p-3">
      <h3 className="text-sm font-bold">{title}</h3>
      {visible.length === 0 ? (
        <p className="text-muted mt-2 text-sm">Belum ada data.</p>
      ) : (
        <ol className="mt-2 space-y-2">
          {visible.map((row) => (
            <li key={row.name}>
              <button
                type="button"
                aria-pressed={selected === row.name}
                onClick={() => onSelect(row.name)}
                className={cn(
                  'w-full rounded-lg p-2 text-left',
                  selected === row.name ? 'bg-accent-soft' : 'hover:bg-canvas',
                )}
              >
                <span className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{row.name}</span>
                  <span className="text-muted shrink-0">
                    {rowCount(row)} checklist {resultFilter ?? ''}
                  </span>
                </span>
                {resultFilter ? (
                  <>
                    <span
                      className="bg-canvas mt-1 block h-2 overflow-hidden rounded-full"
                      aria-label={`${rowCount(row)} ${resultFilter}, ${pct(rowRate(row))}`}
                    >
                      <span
                        className={cn(
                          'block h-full rounded-full',
                          resultFilter === 'OK' ? 'bg-ok' : 'bg-fail',
                        )}
                        style={{ width: `${rowRate(row)}%` }}
                      />
                    </span>
                    <span className={cn('mt-1 block text-xs', THEME[resultFilter].text)}>
                      {THEME[resultFilter].label} {pct(rowRate(row))}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className="bg-fail mt-1 flex h-2 overflow-hidden rounded-full"
                      aria-label={`${row.ok} OK, ${row.notOk} NOT OK`}
                    >
                      <span className="bg-ok block h-full" style={{ width: `${row.okPct}%` }} />
                    </span>
                    <span className="text-muted mt-1 flex justify-between text-xs">
                      <span className="text-ok">
                        OK {pct(row.okPct)} ({row.ok})
                      </span>
                      <span className="text-fail">
                        NOT OK {pct(row.notOkPct)} ({row.notOk})
                      </span>
                    </span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function LevelTwoDashboard({
  drilldown,
  processes,
  onClear,
}: {
  drilldown: Exclude<Drilldown, null>;
  processes: DashboardProcessDetailDto[];
  onClear: () => void;
}) {
  const resultFilter = drilldown.kind === 'result' ? drilldown.value : null;
  const visibleProcesses = processes
    .filter((process) => (resultFilter ? countOf(process, resultFilter) > 0 : process.total > 0))
    .sort((a, b) => a.area.localeCompare(b.area) || a.process.localeCompare(b.process));
  const barRows = [...visibleProcesses].sort((a, b) => {
    const aCount = resultFilter ? countOf(a, resultFilter) : a.total;
    const bCount = resultFilter ? countOf(b, resultFilter) : b.total;
    return bCount - aCount || a.process.localeCompare(b.process);
  });
  const maxBar = Math.max(
    1,
    ...barRows.map((row) => (resultFilter ? countOf(row, resultFilter) : row.total)),
  );

  const tableRows = visibleProcesses.flatMap((process) => {
    const defects = resultFilter === 'OK' ? [] : process.defects;
    const detailRows = defects.length > 0 ? defects : [null];
    const status =
      resultFilter ??
      (process.notOk === 0 ? 'OK' : process.ok === 0 ? 'NOT OK' : 'CAMPUR');
    const qtyChecking = resultFilter
      ? countOf(process, resultFilter)
      : process.total;

    return detailRows.map((defect, index) => ({
      key: `${process.area}|${process.process}|${defect?.name ?? 'none'}|${index}`,
      area: process.area,
      process: process.process,
      defectName: defect?.name ?? '–',
      qtyDefect: defect?.qty ?? 0,
      qtyChecking,
      status,
    }));
  });

  const defectSlices =
    resultFilter === 'NOT_OK'
      ? visibleProcesses
          .flatMap((process) => process.defects)
          .reduce<{ name: string; qty: number }[]>((items, defect) => {
            const existing = items.find((item) => item.name === defect.name);
            if (existing) existing.qty += defect.qty;
            else items.push({ name: defect.name, qty: defect.qty });
            return items;
          }, [])
          .sort((a, b) => b.qty - a.qty)
      : [];
  const isDefectDonut = resultFilter === 'NOT_OK';
  const donutSlices = isDefectDonut
    ? defectSlices.map((item, index) => ({
        ...item,
        color: ['#17663a', '#0f4cbd', '#8a4b9d', '#a65b00', '#b3261e'][index % 5]!,
      }))
    : [
        {
          name: 'OK',
          qty: visibleProcesses.reduce((sum, process) => sum + process.ok, 0),
          color: '#17663a',
        },
        {
          name: 'NOT OK',
          qty:
            resultFilter === 'OK'
              ? 0
              : visibleProcesses.reduce((sum, process) => sum + process.notOk, 0),
          color: '#b3261e',
        },
      ];
  const donutTotal = donutSlices.reduce((sum, item) => sum + item.qty, 0);
  let cumulative = 0;
  const gradient = donutTotal > 0
    ? donutSlices
        .map((item) => {
          const start = (cumulative / donutTotal) * 100;
          cumulative += item.qty;
          return `${item.color} ${start}% ${(cumulative / donutTotal) * 100}%`;
        })
        .join(', ')
    : 'var(--color-line) 0% 100%';

  const title =
    drilldown.kind === 'result'
      ? `Level 2 · Process ${drilldown.value === 'OK' ? 'OK' : 'NOT OK'}`
      : `Level 2 · ${drilldown.kind === 'factory' ? 'Factory' : 'Area'} ${drilldown.value}`;

  return (
    <section className="border-line bg-surface space-y-4 rounded-xl border p-4">
      <div className="flex items-center gap-3">
        <h2 className="mr-auto text-lg font-bold">{title}</h2>
        <button type="button" className="text-accent text-sm font-semibold" onClick={onClear}>
          Hapus filter
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_minmax(14rem,1fr)]">
        <section>
          <h3 className="text-sm font-bold">
            {resultFilter === 'NOT_OK'
              ? 'Qty checklist NOT OK per Process'
              : resultFilter === 'OK'
                ? 'Qty checklist OK per Process'
                : 'Qty checklist per Process'}
          </h3>
          {barRows.length === 0 ? (
            <p className="text-muted mt-3 text-sm">Belum ada data untuk ditampilkan.</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {barRows.map((process) => {
                const qty = resultFilter ? countOf(process, resultFilter) : process.total;
                return (
                  <li key={`${process.area}|${process.process}`}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate font-medium">
                        {process.area} · {process.process}
                      </span>
                      <span className="shrink-0 font-bold">{qty}</span>
                    </div>
                    <div className="bg-canvas h-2 overflow-hidden rounded-full">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          resultFilter === 'NOT_OK' ? 'bg-fail' : 'bg-accent',
                        )}
                        style={{ width: `${(qty / maxBar) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="border-line rounded-lg border p-3">
          <h3 className="text-sm font-bold">
            {isDefectDonut ? 'Komposisi Defect' : 'Komposisi Status'}
          </h3>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-4">
            <div
              role="img"
              aria-label={`${isDefectDonut ? 'Komposisi defect' : 'Komposisi status'}: ${donutTotal}`}
              className="flex size-32 shrink-0 items-center justify-center rounded-full"
              style={{ background: `conic-gradient(${gradient})` }}
            >
              <div className="bg-surface flex size-20 items-center justify-center rounded-full text-center text-sm font-bold">
                {donutTotal}
                <span className="text-muted block text-[10px] font-normal">
                  {isDefectDonut ? 'Defect' : 'Checklist'}
                </span>
              </div>
            </div>
            <ul className="min-w-36 space-y-1 text-xs">
              {donutSlices.map((slice) => (
                <li key={slice.name} className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: slice.color }} />
                  <span className="min-w-0 flex-1 truncate">{slice.name}</span>
                  <span className="font-semibold">
                    {slice.qty} · {pct(donutTotal ? (slice.qty / donutTotal) * 100 : 0)}
                  </span>
                </li>
              ))}
              {donutSlices.length === 0 && <li className="text-muted">Belum ada defect.</li>}
            </ul>
          </div>
        </section>
      </div>

      <div className="border-line overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[42rem] text-left text-sm">
          <thead className="bg-canvas text-muted text-xs uppercase">
            <tr>
              <th className="px-3 py-2">Area</th>
              <th className="px-3 py-2">Process</th>
              <th className="px-3 py-2">Defect Name</th>
              <th className="px-3 py-2 text-right">Qty Defect</th>
              <th className="px-3 py-2 text-right">Qty Checking</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {tableRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-muted px-3 py-4">
                  Belum ada data untuk ditampilkan.
                </td>
              </tr>
            ) : (
              tableRows.map((row) => (
                <tr key={row.key}>
                  <td className="px-3 py-2">{row.area}</td>
                  <td className="px-3 py-2">{row.process}</td>
                  <td className="px-3 py-2">{row.defectName}</td>
                  <td className="px-3 py-2 text-right">{row.qtyDefect}</td>
                  <td className="px-3 py-2 text-right">{row.qtyChecking}</td>
                  <td
                    className={cn(
                      'px-3 py-2 font-semibold',
                      row.status === 'OK'
                        ? 'text-ok'
                        : row.status === 'NOT_OK'
                          ? 'text-fail'
                          : 'text-muted',
                    )}
                  >
                    {row.status === 'NOT_OK' ? 'NOT OK' : row.status}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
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

  const clearDrilldown = () => {
    if (drilldown?.kind === 'factory') setFilters({ ...filters, factory: '' });
    if (drilldown?.kind === 'area') setFilters({ ...filters, area: '' });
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
                rows={data.factoryStats}
                resultFilter={drilldown?.kind === 'result' ? drilldown.value : null}
                selected={drilldown?.kind === 'factory' ? drilldown.value : ''}
                onSelect={selectFactory}
              />
              <DistributionChart
                title="Top Area"
                rows={data.areas.map((area) => ({
                  name: area.name,
                  detail: '',
                  ok: area.ok,
                  notOk: area.notOk,
                  total: area.total,
                  okPct: area.okPct,
                  notOkPct: area.notOkPct,
                }))}
                resultFilter={drilldown?.kind === 'result' ? drilldown.value : null}
                selected={drilldown?.kind === 'area' ? drilldown.value : ''}
                onSelect={selectArea}
              />
            </div>

            {drilldown ? (
              <LevelTwoDashboard
                key={`${drilldown.kind}|${drilldown.value}`}
                drilldown={drilldown}
                processes={data.processDetails}
                onClear={clearDrilldown}
              />
            ) : (
              <p className="text-muted text-sm">
                Pilih KPI, Factory, atau Area untuk melihat detail Level 2.
              </p>
            )}

            <details className="text-muted text-xs">
              <summary className="cursor-pointer">Rumus perhitungan</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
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
