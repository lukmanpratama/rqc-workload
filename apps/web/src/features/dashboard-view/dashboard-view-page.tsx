import type {
  DashboardCounts,
  DashboardDefectDto,
  DashboardFindingDto,
  DashboardRankDto,
} from '@rqc/shared';
import { useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
import { useMe } from '@/features/auth/use-auth';
import { apiUrl, errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import {
  type DashboardFilters,
  type PointRef,
  useFinding,
  useOverview,
  useRows,
} from './dashboard-api';

type Result = 'OK' | 'NOT_OK';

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
  result,
  selected,
  onSelect,
}: {
  title: string;
  rows: DashboardRankDto[];
  result: Result;
  selected: string;
  onSelect: (name: string) => void;
}) {
  const count = (row: DashboardRankDto) => countOf(row, result);
  const percentage = (row: DashboardRankDto) => pctOf(row, result);
  const visible = rows
    .filter((row) => count(row) > 0)
    .sort((a, b) => count(b) - count(a) || a.name.localeCompare(b.name))
    .slice(0, 5);

  return (
    <section className="border-line bg-surface rounded-xl border p-3">
      <h3 className="text-sm font-bold">{title}</h3>
      {visible.length === 0 ? (
        <p className="text-muted mt-2 text-sm">Belum ada data {THEME[result].label}.</p>
      ) : (
        <ol className="mt-2 space-y-3">
          {visible.map((row) => (
            <li key={row.name}>
              <button
                type="button"
                aria-pressed={selected === row.name}
                onClick={() => onSelect(row.name)}
                className={cn(
                  'w-full rounded-lg p-2 text-left',
                  selected === row.name ? THEME[result].soft : 'hover:bg-canvas',
                )}
              >
                <span className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{row.name}</span>
                  <span className="shrink-0 font-bold">{pct(percentage(row))}</span>
                </span>
                <span className="bg-canvas mt-1 block h-2 overflow-hidden rounded-full">
                  <span
                    className={cn(
                      'block h-full rounded-full',
                      result === 'OK' ? 'bg-ok' : 'bg-fail',
                    )}
                    style={{ width: `${percentage(row)}%` }}
                  />
                </span>
                <span className="text-muted mt-1 block text-xs">
                  {count(row)} checklist {THEME[result].label}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function TopDefectChart({ rows }: { rows: DashboardDefectDto[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const maxQty = Math.max(1, ...rows.map((row) => row.qty));
  const selectedDefect = rows.find((row) => row.name === selected);

  return (
    <section className="border-line bg-surface rounded-xl border p-3">
      <h3 className="text-sm font-bold">Top Defect</h3>
      {rows.length === 0 ? (
        <p className="text-muted mt-2 text-sm">Belum ada defect yang ditemukan.</p>
      ) : (
        <div className="mt-2 space-y-2">
          {rows.map((row) => (
            <button
              key={row.name}
              type="button"
              aria-pressed={selected === row.name}
              onClick={() => setSelected((current) => (current === row.name ? null : row.name))}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm',
                selected === row.name ? 'bg-accent-soft' : 'hover:bg-canvas',
              )}
            >
              <span className="w-28 shrink-0 truncate">{row.name}</span>
              <span className="bg-canvas h-2 min-w-8 flex-1 overflow-hidden rounded-full">
                <span
                  className="bg-accent block h-full rounded-full"
                  style={{ width: `${Math.max(2, (row.qty / maxQty) * 100)}%` }}
                />
              </span>
              <span className="w-20 shrink-0 text-right font-semibold">
                {row.rate.toFixed(1)}%
              </span>
            </button>
          ))}
        </div>
      )}
      {selectedDefect && (
        <div className="border-line bg-canvas mt-3 rounded-lg border p-3 text-sm">
          <h4 className="font-semibold">{selectedDefect.name}</h4>
          <dl className="mt-2 grid grid-cols-2 gap-1">
            <dt className="text-muted">Qty Defect</dt>
            <dd>{selectedDefect.qty}</dd>
            <dt className="text-muted">Checklist terdampak</dt>
            <dd>{selectedDefect.checklistCount}</dd>
            <dt className="text-muted">Defect Rate</dt>
            <dd>{selectedDefect.rate.toFixed(1)}%</dd>
          </dl>
        </div>
      )}
    </section>
  );
}

function donutPoint(fraction: number, radius: number): string {
  const angle = fraction * Math.PI * 2 - Math.PI / 2;
  return `${60 + radius * Math.cos(angle)} ${60 + radius * Math.sin(angle)}`;
}

function donutSegment(start: number, end: number): string {
  const largeArc = end - start > 0.5 ? 1 : 0;
  const outerStart = donutPoint(start, 48);
  const outerEnd = donutPoint(end, 48);
  const innerEnd = donutPoint(end, 30);
  const innerStart = donutPoint(start, 30);

  return `M ${outerStart} A 48 48 0 ${largeArc} 1 ${outerEnd} L ${innerEnd} A 30 30 0 ${largeArc} 0 ${innerStart} Z`;
}

function pointForRank(
  row: DashboardRankDto,
  areas: NonNullable<ReturnType<typeof useOverview>['data']>['areas'],
): PointRef | null {
  for (const area of areas) {
    const processPrefix = `${area.name} · `;
    if (!row.detail.startsWith(processPrefix)) continue;

    const processName = row.detail.slice(processPrefix.length);
    const process = area.processes.find((candidate) => candidate.name === processName);
    if (process?.points.some((point) => point.title === row.name)) {
      return { result: 'NOT_OK', area: area.name, process: processName, title: row.name };
    }
  }
  return null;
}

const TOP_POINT_COLORS = ['#b3261e', '#0f4cbd', '#17663a', '#8a4b9d', '#a65b00'];

function TopPointDonut({
  rows,
  areas,
  filters,
}: {
  rows: DashboardRankDto[];
  areas: NonNullable<ReturnType<typeof useOverview>['data']>['areas'];
  filters: DashboardFilters;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const total = rows.reduce((sum, row) => sum + row.notOk, 0);
  const segments = rows.reduce<
    { row: DashboardRankDto; key: string; start: number; end: number; color: string }[]
  >((result, row, index) => {
    const start = result.at(-1)?.end ?? 0;
    const end = total === 0 ? 0 : start + row.notOk / total;
    result.push({
      row,
      key: `${row.name}|${row.detail}`,
      start,
      end,
      color: TOP_POINT_COLORS[index % TOP_POINT_COLORS.length]!,
    });
    return result;
  }, []);
  const selected = segments.find((segment) => segment.key === selectedKey);
  const selectedPoint = selected ? pointForRank(selected.row, areas) : null;

  if (rows.length === 0) {
    return <p className="text-muted text-sm">Belum ada Not OK untuk ditampilkan.</p>;
  }

  const choose = (key: string) => setSelectedKey((current) => (current === key ? null : key));

  return (
    <section className="border-line bg-surface rounded-xl border p-3">
      <h3 className="text-sm font-bold">Donut Top 5 Point Not OK</h3>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <svg
          viewBox="0 0 120 120"
          role="group"
          aria-label={`Donut Top 5 Not OK, total ${total}`}
          className="size-36 shrink-0"
        >
          <circle
            cx="60"
            cy="60"
            r="39"
            fill="none"
            stroke="var(--color-line)"
            strokeWidth="18"
          />
          {segments.map(({ row, key, start, end, color }) => {
            const fullCircle = end - start >= 1;
            const label = `${row.name}: ${row.notOk} Not OK`;
            const activate = () => choose(key);
            const onKeyDown = (event: KeyboardEvent<SVGPathElement | SVGCircleElement>) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                activate();
              }
            };
            const common = {
              role: 'button' as const,
              tabIndex: 0,
              'aria-label': label,
              'aria-pressed': selectedKey === key,
              className: 'cursor-pointer',
              onClick: activate,
              onKeyDown,
            };

            return fullCircle ? (
              <circle
                key={key}
                cx="60"
                cy="60"
                r="39"
                fill="none"
                stroke={color}
                strokeWidth="18"
                {...common}
              />
            ) : (
              <path
                key={key}
                d={donutSegment(start, end)}
                fill={color}
                stroke="var(--color-surface)"
                strokeWidth="1"
                {...common}
              />
            );
          })}
          <text x="60" y="58" textAnchor="middle" className="fill-ink text-xl font-bold">
            {total}
          </text>
          <text x="60" y="73" textAnchor="middle" className="fill-muted text-[8px]">
            NOT OK
          </text>
        </svg>
        <div className="min-w-52 flex-1 space-y-1">
          {segments.map(({ row, key, color }) => (
            <button
              key={key}
              type="button"
              aria-pressed={selectedKey === key}
              onClick={() => choose(key)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm',
                selectedKey === key ? 'bg-fail-soft' : 'hover:bg-canvas',
              )}
            >
              <span className="size-3 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
              <span className="min-w-0 flex-1 truncate">{row.name}</span>
              <span className="shrink-0 font-semibold">
                {row.notOk} · {pct((row.notOk / total) * 100)}
              </span>
            </button>
          ))}
        </div>
      </div>
      {selected && selectedPoint && (
        <div className="border-line mt-3 border-t pt-2">
          <p className="mb-1 text-sm font-semibold">{selected.row.name}</p>
          <ChecklistRows filters={filters} point={selectedPoint} />
        </div>
      )}
    </section>
  );
}

function FindingDetail({ itemId }: { itemId: string }) {
  const finding = useFinding(itemId);

  if (finding.isPending) return <p className="text-muted p-3 text-sm">Memuat…</p>;
  if (finding.error) {
    return (
      <p role="alert" className="text-fail p-3 text-sm">
        {errorMessage(finding.error)}
      </p>
    );
  }
  const data: DashboardFindingDto = finding.data;

  return (
    <div className="bg-canvas space-y-3 rounded-lg p-3 text-sm">
      <p className="font-semibold">Finding Detail</p>
      <div>
        <p className="text-muted text-xs">Remarks</p>
        <p>{data.remarks || '–'}</p>
      </div>
      {data.findings.length === 0 && <p className="text-muted">Tidak ada defect finding.</p>}
      {data.findings.map((item, index) => (
        <div key={item.id} className="border-line bg-surface rounded-lg border p-3">
          <p className="font-semibold">
            Defect {index + 1}: {item.defectName || '–'}
            {item.qty !== null && <span className="text-muted font-normal"> · Qty {item.qty}</span>}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {item.photos.length === 0 && <span className="text-muted">Tanpa foto</span>}
            {item.photos.map((photo, photoIndex) => (
              <a
                key={photo.id}
                href={apiUrl(`/dashboard/photos/${photo.id}`)}
                target="_blank"
                rel="noreferrer"
              >
                <img
                  src={apiUrl(`/dashboard/photos/${photo.id}`)}
                  alt={`Foto defect ${index + 1}, ke-${photoIndex + 1}`}
                  loading="lazy"
                  className="size-24 rounded-lg object-cover"
                />
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ChecklistRows({ filters, point }: { filters: DashboardFilters; point: PointRef }) {
  const rows = useRows(filters, point);
  const [openItem, setOpenItem] = useState<string | null>(null);

  if (rows.isPending) return <p className="text-muted p-3 text-sm">Memuat…</p>;
  if (rows.error) {
    return (
      <p role="alert" className="text-fail p-3 text-sm">
        {errorMessage(rows.error)}
      </p>
    );
  }

  return (
    <div className="space-y-2 pt-2">
      <p className="text-sm font-semibold">Detail Checklist</p>
      {rows.data.length === 0 && <p className="text-muted text-sm">Tidak ada data.</p>}
      <ul className="space-y-2">
        {rows.data.map((row) => (
          <li key={row.itemId} className="border-line bg-surface rounded-lg border">
            <button
              type="button"
              aria-expanded={openItem === row.itemId}
              onClick={() => setOpenItem(openItem === row.itemId ? null : row.itemId)}
              className="w-full p-3 text-left text-sm"
            >
              <span className="font-semibold">
                {row.date} · {row.time}
              </span>
              <span className="text-muted block">
                {row.factory} · {row.cell} · {row.nik} · {row.rqc}
              </span>
              <span className="text-accent mt-1 block text-xs font-semibold">
                {openItem === row.itemId ? 'Tutup Finding Detail' : 'Lihat Finding Detail →'}
              </span>
            </button>
            {openItem === row.itemId && (
              <div className="px-3 pb-3">
                <FindingDetail itemId={row.itemId} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ResultTree({
  result,
  areas,
  filters,
}: {
  result: Result;
  areas: NonNullable<ReturnType<typeof useOverview>['data']>['areas'];
  filters: DashboardFilters;
}) {
  const theme = THEME[result];
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<PointRef | null>(null);
  const toggle = (key: string) =>
    setOpenKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const visible = areas.filter((area) => countOf(area, result) > 0);
  if (visible.length === 0) {
    return <p className="text-muted py-4 text-sm">Belum ada data pada periode ini.</p>;
  }

  return (
    <ul className="space-y-3">
      {visible.map((area) => (
        <li key={area.name} className="border-line bg-surface rounded-xl border">
          <button
            type="button"
            aria-expanded={openKeys.has(area.name)}
            onClick={() => toggle(area.name)}
            className="flex w-full items-center justify-between gap-2 p-3 text-left"
          >
            <span>
              <span className="text-muted block text-xs">Area</span>
              <span className="font-bold">{area.name}</span>
            </span>
            <Badge tone={result === 'OK' ? 'ok' : 'fail'}>
              {pct(pctOf(area, result))} · {countOf(area, result)}
            </Badge>
          </button>

          {openKeys.has(area.name) && (
            <ul className="border-line space-y-2 border-t p-3">
              {area.processes
                .filter((process) => countOf(process, result) > 0)
                .map((process) => {
                  const processKey = `${area.name}|${process.name}`;
                  return (
                    <li key={processKey} className={cn('rounded-lg', theme.soft)}>
                      <button
                        type="button"
                        aria-expanded={openKeys.has(processKey)}
                        onClick={() => toggle(processKey)}
                        className="flex w-full items-center justify-between gap-2 p-3 text-left"
                      >
                        <span>
                          <span className="text-muted block text-xs">Proses</span>
                          <span className="font-semibold">{process.name}</span>
                        </span>
                        <span className={cn('text-sm font-bold', theme.text)}>
                          {pct(pctOf(process, result))}
                        </span>
                      </button>

                      {openKeys.has(processKey) && (
                        <ul className="space-y-2 px-3 pb-3">
                          {process.points
                            .filter((point) => countOf(point, result) > 0)
                            .map((point) => {
                              const ref: PointRef = {
                                result,
                                area: area.name,
                                process: process.name,
                                title: point.title,
                              };
                              const isSelected =
                                selected?.title === point.title &&
                                selected.area === area.name &&
                                selected.process === process.name;
                              const n = countOf(point, result);
                              return (
                                <li key={point.title} className="bg-surface rounded-lg">
                                  <button
                                    type="button"
                                    aria-expanded={isSelected}
                                    onClick={() => setSelected(isSelected ? null : ref)}
                                    className="w-full p-3 text-left text-sm"
                                  >
                                    <span className="text-muted block text-xs">Point SOP</span>
                                    {point.title}
                                    <span className={cn('font-semibold', theme.text)}>
                                      {result === 'NOT_OK' && point.type === 'VALIDATION'
                                        ? ` - ${n} Defect Not Ok`
                                        : ` - ${n} ${theme.label.replace('NOT OK', 'Not Ok')}`}
                                    </span>
                                  </button>
                                  {isSelected && (
                                    <div className="px-3 pb-3">
                                      <ChecklistRows filters={filters} point={ref} />
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                        </ul>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
        </li>
      ))}
    </ul>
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
  const [result, setResult] = useState<Result | null>(null);
  const overview = useOverview(filters);
  const data = overview.data;

  return (
    <>
      <header className="bg-brand pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-4 pb-3">
          <h1 className="mr-auto text-xl font-bold">Dashboard OK / Not OK</h1>
          {me.data?.role === 'ADMIN' ? (
            <Link
              to="/admin"
              className="rounded-lg border border-white/40 px-3 py-2 text-sm"
            >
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
              onChange={(event) => setFilters({ ...filters, factory: event.target.value })}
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
              onChange={(event) => setFilters({ ...filters, area: event.target.value })}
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
                active={result === 'OK'}
                onClick={() => setResult(result === 'OK' ? null : 'OK')}
              />
              <SummaryCard
                result="NOT_OK"
                counts={data.summary}
                active={result === 'NOT_OK'}
                onClick={() => setResult(result === 'NOT_OK' ? null : 'NOT_OK')}
              />
            </div>

            {result ? (
              <section className="space-y-3">
                {result === 'NOT_OK' && <h2 className="text-lg font-bold">Top 5 Not OK</h2>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <DistributionChart
                    title="Top Factory"
                    rows={data.factoryStats}
                    result={result}
                    selected={filters.factory}
                    onSelect={(factory) =>
                      setFilters({
                        ...filters,
                        factory: filters.factory === factory ? '' : factory,
                      })
                    }
                  />
                  <DistributionChart
                    title="Top Area"
                    rows={data.areas.map(({ name, ...counts }) => ({
                      name,
                      detail: '',
                      ...counts,
                    }))}
                    result={result}
                    selected={filters.area}
                    onSelect={(area) =>
                      setFilters({ ...filters, area: filters.area === area ? '' : area })
                    }
                  />
                </div>
                {result === 'NOT_OK' && (
                  <>
                    <TopDefectChart rows={data.defects} />
                    <TopPointDonut
                      key={`${filters.from}|${filters.to}|${filters.factory}|${filters.area}|${filters.cell}|${filters.rqc}`}
                      rows={data.top.points}
                      areas={data.areas}
                      filters={filters}
                    />
                  </>
                )}
                <h2 className="text-lg font-bold">
                  Daftar proses {result === 'OK' ? 'OK' : 'Not OK'}
                </h2>
                <ResultTree
                  key={`${result}|${filters.from}|${filters.to}|${filters.factory}|${filters.area}|${filters.cell}|${filters.rqc}`}
                  result={result}
                  areas={data.areas}
                  filters={filters}
                />
              </section>
            ) : (
              <p className="text-muted text-sm">
                Pilih OK atau Not OK untuk melihat daftar proses, lalu Area → Proses → Point SOP.
              </p>
            )}

            <details className="text-muted text-xs">
              <summary className="cursor-pointer">Rumus perhitungan</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>OK % = OK / (OK + Not OK) × 100%</li>
                <li>Not OK % = Not OK / (OK + Not OK) × 100%</li>
                <li>Process OK % = OK pada proses / total checklist dinilai pada proses × 100%</li>
                <li>
                  Process Not OK % = Not OK pada proses / total checklist dinilai pada proses × 100%
                </li>
                <li>Hanya Cell yang sudah dikirim; point NA tidak dihitung.</li>
              </ul>
            </details>
          </>
        )}
      </main>
    </>
  );
}
