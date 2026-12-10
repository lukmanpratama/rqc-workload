import type { DashboardCounts, DashboardFindingDto, DashboardRankDto } from '@rqc/shared';
import { useState } from 'react';
import { Link } from 'react-router';

import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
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

function TopList({ title, rows }: { title: string; rows: DashboardRankDto[] }) {
  return (
    <section className="border-line bg-surface rounded-xl border p-3">
      <h3 className="text-sm font-bold">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-muted mt-2 text-sm">Belum ada Not OK.</p>
      ) : (
        <ol className="mt-2 space-y-2">
          {rows.map((row, index) => (
            <li key={`${row.name}|${row.detail}`} className="flex items-start gap-2 text-sm">
              <span className="bg-fail-soft text-fail flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{row.name}</span>
                {row.detail && <span className="text-muted block text-xs">{row.detail}</span>}
              </span>
              <span className="text-fail shrink-0 text-right text-xs font-bold">
                {row.notOk} Not OK
                <span className="text-muted block font-normal">{pct(row.notOkPct)}</span>
              </span>
            </li>
          ))}
        </ol>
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
  const [filters, setFilters] = useState<DashboardFilters>({
    from: '',
    to: '',
    factory: '',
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
          <Link to="/login" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
            Masuk
          </Link>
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

            <div className="space-y-3">
              <h2 className="text-lg font-bold">Top 5 Not OK</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <TopList title="Top Factory" rows={data.top.factories} />
                <TopList title="Top Cell" rows={data.top.cells} />
                <TopList title="Top Point" rows={data.top.points} />
                <TopList title="Top RQC" rows={data.top.rqcs} />
              </div>
            </div>

            {result ? (
              <section className="space-y-3">
                <h2 className="text-lg font-bold">
                  Daftar proses {result === 'OK' ? 'OK' : 'Not OK'}
                </h2>
                <ResultTree
                  key={`${result}|${filters.from}|${filters.to}|${filters.factory}|${filters.cell}|${filters.rqc}`}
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
