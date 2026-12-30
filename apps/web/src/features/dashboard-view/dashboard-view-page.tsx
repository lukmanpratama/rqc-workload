import type {
  DashboardCounts,
  DashboardChecklistOccurrenceDto,
  DashboardChecklistSummaryDto,
  DashboardFactoryAreaDto,
  DashboardProcessDetailDto,
  DashboardContributionDto,
} from '@rqc/shared';
import type { DashboardSection } from '@rqc/validation';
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
  | { kind: 'factory'; value: string }
  | { kind: 'area'; value: string; factory?: string; result?: Result }
  | {
      kind: 'defect';
      value: string;
      parent?: { kind: 'factory' | 'area'; value: string; factory?: string; result?: Result };
    }
  | null;

const pct = (value: number) => `${value.toFixed(2)}%`;
const defectPct = pct;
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

const AREA_COLORS = ['#2679f9', '#1fa58a', '#f4bd35', '#8365e8', '#e36b48', '#6583a6'];

function FloatingChartTooltip({
  x,
  y,
  children,
}: {
  x: number;
  y: number;
  children: React.ReactNode;
}) {
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 768;
  const estimatedWidth = 220;
  const placeLeft = x + 14 + estimatedWidth > viewportWidth - 8;
  const left = placeLeft ? Math.max(8, x - estimatedWidth - 10) : Math.max(8, x + 14);
  const top = Math.min(Math.max(8, y - 14), Math.max(8, viewportHeight - 64));

  return (
    <div
      role="tooltip"
      style={{ left, top }}
      className="border-line bg-ink pointer-events-none fixed z-50 max-w-56 rounded-lg border px-2.5 py-1.5 text-xs text-white shadow-lg"
    >
      {children}
    </div>
  );
}

function TopFactoryChart({
  rows,
  selected,
  onSelect,
}: {
  rows: DashboardContributionDto[];
  selected: string;
  onSelect: (name: string) => void;
}) {
  const [hovered, setHovered] = useState<{
    row: DashboardContributionDto;
    x: number;
    y: number;
  } | null>(null);

  return (
    <section className="border-line bg-surface relative flex min-w-0 flex-col overflow-hidden rounded-xl border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-accent">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
            <path d="M3 21V8l6 3V7l6 4V3h6v18H3Zm2-2h2v-2H5v2Zm0-4h2v-2H5v2Zm5 4h2v-2h-2v2Zm0-4h2v-2h-2v2Zm5 4h2v-2h-2v2Zm0-4h2v-2h-2v2Zm1-8h2V5h-2v2Zm0 4h2V9h-2v2Z" />
          </svg>
        </span>
        <h3 className="mr-auto text-sm font-bold">Top Factory</h3>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1">
            <span className="bg-ok size-2.5 rounded-xs" />
            OK
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="bg-fail size-2.5 rounded-xs" />
            NOT OK
          </span>
        </div>
      </div>

      {hovered && (
        <FloatingChartTooltip x={hovered.x} y={hovered.y}>
          <p className="font-bold">{hovered.row.name}</p>
          <p>
            OK: {pct(hovered.row.okPct)} ({hovered.row.ok})
          </p>
          <p>
            NOT OK: {pct(hovered.row.notOkPct)} ({hovered.row.notOk})
          </p>
          <p className="text-white/75">Total: {hovered.row.total}</p>
        </FloatingChartTooltip>
      )}

      {rows.length === 0 ? (
        <p className="text-muted mt-3 text-sm">Belum ada data.</p>
      ) : (
        <div className="mt-2 w-full min-w-0 overflow-x-auto pb-1">
          <div role="list" aria-label="Top Factory" className="flex w-max min-w-full items-end gap-1">
            {rows.map((row) => {
              const isSelected = selected === row.name;
              return (
                <button
                  key={row.name}
                  type="button"
                  role="listitem"
                  aria-pressed={isSelected}
                  onMouseEnter={(event) =>
                    setHovered({ row, x: event.clientX, y: event.clientY })
                  }
                  onMouseMove={(event) =>
                    setHovered({ row, x: event.clientX, y: event.clientY })
                  }
                  onMouseLeave={() =>
                    setHovered((current) => (current?.row.name === row.name ? null : current))
                  }
                  onFocus={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setHovered({ row, x: rect.right, y: rect.top + rect.height / 2 });
                  }}
                  onBlur={() =>
                    setHovered((current) => (current?.row.name === row.name ? null : current))
                  }
                  onClick={() => onSelect(row.name)}
                  className={cn(
                    'flex w-16 shrink-0 flex-1 flex-col items-center rounded-lg p-1 text-center transition-colors',
                    isSelected ? 'bg-accent-soft ring-accent/40 ring-1' : 'hover:bg-canvas',
                  )}
                >
                  <div className="border-line flex h-28 w-full items-end justify-center gap-1 border-b px-0.5 pb-1">
                    <div className="flex h-full flex-1 flex-col items-center justify-end gap-0.5">
                      <span className="text-ok text-[9px] leading-none font-bold tracking-tight">
                        {pct(row.okPct)}
                      </span>
                      <div className="bg-canvas flex h-20 w-3.5 items-end overflow-hidden rounded-t">
                        <div
                          className="bg-ok w-full rounded-t"
                          style={{
                            height: row.okPct > 0 ? `${Math.max(row.okPct, 4)}%` : '0%',
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex h-full flex-1 flex-col items-center justify-end gap-0.5">
                      <span className="text-fail text-[9px] leading-none font-bold tracking-tight">
                        {pct(row.notOkPct)}
                      </span>
                      <div className="bg-canvas flex h-20 w-3.5 items-end overflow-hidden rounded-t">
                        <div
                          className="bg-fail w-full rounded-t"
                          style={{
                            height: row.notOkPct > 0 ? `${Math.max(row.notOkPct, 4)}%` : '0%',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <span className="mt-1 w-full truncate text-[10px] font-semibold" title={row.name}>
                    {row.name}
                  </span>
                  <span className="text-muted text-[9px]">
                    {row.ok}/{row.notOk}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-muted mt-auto pt-2 text-[10px]">
        Persentase OK dan NOT OK per Factory (jumlah OK/NOT OK).
      </p>
    </section>
  );
}

function TopAreaByFactoryChart({
  groups,
  selectedFactory,
  selectedArea,
  resultFilter,
  onSelect,
}: {
  groups: DashboardFactoryAreaDto[];
  selectedFactory: string;
  selectedArea: string;
  resultFilter: '' | 'OK' | 'NOT_OK';
  onSelect: (factory: string, area: string) => void;
}) {
  const [hovered, setHovered] = useState<{
    factory: string;
    area: DashboardContributionDto;
    x: number;
    y: number;
  } | null>(null);
  const areaNames = [
    ...new Set(groups.flatMap((group) => group.areas.map((area) => area.name))),
  ].sort((a, b) => a.localeCompare(b));
  const colorByArea = new Map(
    areaNames.map((name, index) => [name, AREA_COLORS[index % AREA_COLORS.length]!] as const),
  );
  const rawMax = Math.max(0, ...groups.flatMap((group) => group.areas.map((area) => area.notOkPct)));
  const axisMax = rawMax <= 8 ? 8 : Math.ceil(rawMax / 5) * 5;
  const ticks = [axisMax, (axisMax * 3) / 4, axisMax / 2, axisMax / 4, 0];

  return (
    <section className="border-line bg-surface relative flex min-w-0 flex-col overflow-hidden rounded-xl border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-accent">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
            <path d="M12 2a8 8 0 0 0-8 8c0 5.5 8 12 8 12s8-6.5 8-12a8 8 0 0 0-8-8Zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" />
          </svg>
        </span>
        <h3 className="mr-auto text-sm font-bold">Top Area NOT OK per Factory</h3>
        {areaNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-medium">
            {areaNames.map((name) => (
              <span key={name} className="inline-flex items-center gap-1">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: colorByArea.get(name) }}
                />
                <span>{name}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {hovered && (
        <FloatingChartTooltip x={hovered.x} y={hovered.y}>
          <p className="font-bold">
            {hovered.factory} · {hovered.area.name}
          </p>
          <p>
            NOT OK: {pct(hovered.area.notOkPct)} ({hovered.area.notOk}/{hovered.area.total})
          </p>
          <p>
            OK: {pct(hovered.area.okPct)} ({hovered.area.ok})
          </p>
        </FloatingChartTooltip>
      )}

      {groups.length === 0 ? (
        <p className="text-muted mt-3 text-sm">Belum ada data.</p>
      ) : (
        <div className="mt-2 flex min-w-0 items-stretch gap-1.5">
          <div
            aria-hidden="true"
            className="text-muted flex h-28 shrink-0 flex-col justify-between pt-3 pb-1 text-right text-[9px] leading-none"
          >
            {ticks.map((tick) => (
              <span key={tick}>{Number.isInteger(tick) ? `${tick}%` : `${tick.toFixed(2)}%`}</span>
            ))}
          </div>

          <div className="min-w-0 flex-1 overflow-x-auto pb-1">
            <div
              role="list"
              aria-label="Top Area NOT OK per Factory"
              className="flex w-max min-w-full items-end gap-2 px-0.5"
            >
              {groups.map((group) => (
                <div
                  key={group.factory}
                  role="listitem"
                  className="flex shrink-0 flex-col items-center"
                >
                  <div className="border-line flex h-28 items-end gap-0.5 border-b px-1 pb-1">
                    {group.areas.map((area) => {
                      const active =
                        selectedFactory === group.factory &&
                        selectedArea === area.name &&
                        resultFilter === 'NOT_OK';
                      const color = colorByArea.get(area.name) ?? AREA_COLORS[0]!;
                      const heightPct = axisMax > 0 ? (area.notOkPct / axisMax) * 100 : 0;

                      return (
                        <button
                          key={`${group.factory}-${area.name}`}
                          type="button"
                          aria-label={`${group.factory} ${area.name} ${pct(area.notOkPct)}`}
                          aria-pressed={active}
                          onMouseEnter={(event) =>
                            setHovered({
                              factory: group.factory,
                              area,
                              x: event.clientX,
                              y: event.clientY,
                            })
                          }
                          onMouseMove={(event) =>
                            setHovered({
                              factory: group.factory,
                              area,
                              x: event.clientX,
                              y: event.clientY,
                            })
                          }
                          onMouseLeave={() =>
                            setHovered((current) =>
                              current?.factory === group.factory &&
                              current.area.name === area.name
                                ? null
                                : current,
                            )
                          }
                          onFocus={(event) => {
                            const rect = event.currentTarget.getBoundingClientRect();
                            setHovered({
                              factory: group.factory,
                              area,
                              x: rect.right,
                              y: rect.top + rect.height / 2,
                            });
                          }}
                          onBlur={() =>
                            setHovered((current) =>
                              current?.factory === group.factory &&
                              current.area.name === area.name
                                ? null
                                : current,
                            )
                          }
                          onClick={() => onSelect(group.factory, area.name)}
                          className={cn(
                            'flex h-full w-7 shrink-0 flex-col items-center justify-end gap-0.5 rounded-sm pt-0.5 transition-colors',
                            active ? 'bg-accent-soft ring-accent/50 ring-1' : 'hover:bg-canvas',
                          )}
                        >
                          <span className="text-[9px] leading-none font-bold tracking-tight">
                            {pct(area.notOkPct)}
                          </span>
                          <div className="bg-canvas flex h-20 w-3.5 items-end overflow-hidden rounded-t">
                            <div
                              className="w-full rounded-t"
                              style={{
                                background: color,
                                height: area.notOkPct > 0 ? `${Math.max(heightPct, 4)}%` : '0%',
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <span className="mt-1 text-[10px] font-semibold">{group.factory}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <p className="text-muted mt-auto pt-2 text-[10px]">
        Persentase NOT OK per Area di tiap Factory. Klik batang untuk lihat detail.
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
  const checking = processes.reduce((sum, process) => sum + process.checkingQty, 0);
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
    .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));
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
          <ol className="max-h-80 space-y-1 overflow-y-auto">
            {rows.map((row) => (
              <li key={row.name}>
                <button
                  type="button"
                  aria-pressed={selected?.name === row.name}
                  onClick={() => {
                    setSelectedName(row.name);
                    onShowDetail(row.name);
                  }}
                  className={cn(
                    'grid w-full grid-cols-[7rem_minmax(0,1fr)_3.5rem] items-center gap-2 rounded-md p-1 text-left text-xs',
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
                  <span className="text-right font-semibold">{defectPct(row.rate)}</span>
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
                <dd className="font-semibold">{defectPct(selected.rate)}</dd>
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
          {item.supervisor && (
            <p className="text-muted mt-0.5 text-xs">Pengawas: {item.supervisor}</p>
          )}
        </div>
        <span className={cn('rounded-full px-2 py-1 text-xs font-semibold', statusStyle)}>
          {status}
        </span>
      </div>
      {item.result === 'NOT_OK' && (
        <div className="bg-fail-soft mt-2 rounded-lg p-2">
          {(item.remarks || item.photos.length > 0) && (
            <div className="mb-2">
              <p className="text-fail text-xs font-bold">Temuan NOT OK</p>
              {item.remarks && <p className="mt-0.5 text-xs text-ink">{item.remarks}</p>}
              {item.photos.length > 0 && (
                <ul aria-label="Foto checklist" className="mt-1 flex flex-wrap gap-2">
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
            </div>
          )}
          {(item.improvementNotes || (item.improvementPhotos ?? []).length > 0) && (
            <div className="mb-2">
              <p className="text-ok text-xs font-bold">Improvement / Perbaikan</p>
              {item.improvementNotes && (
                <p className="mt-0.5 text-xs">{item.improvementNotes}</p>
              )}
              {(item.improvementPhotos ?? []).length > 0 && (
                <ul aria-label="Foto improvement" className="mt-1 flex flex-wrap gap-2">
                  {(item.improvementPhotos ?? []).map((photo, index) => (
                    <li key={photo.id}>
                      <a
                        href={apiUrl(`/dashboard/photos/${photo.id}`)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <img
                          src={apiUrl(`/dashboard/photos/${photo.id}`)}
                          alt={`Foto improvement ke-${index + 1}`}
                          className="border-line size-16 rounded-md border object-cover"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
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
                  {(defect.improvementNotes || (defect.improvementPhotos ?? []).length > 0) && (
                    <div className="mt-1.5">
                      <p className="text-ok font-semibold">Improvement / Perbaikan</p>
                      {defect.improvementNotes && (
                        <p className="mt-0.5">{defect.improvementNotes}</p>
                      )}
                      {(defect.improvementPhotos ?? []).length > 0 && (
                        <ul className="mt-1 flex flex-wrap gap-2">
                          {(defect.improvementPhotos ?? []).map((photo, index) => (
                            <li key={photo.id}>
                              <a
                                href={apiUrl(`/dashboard/photos/${photo.id}`)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <img
                                  src={apiUrl(`/dashboard/photos/${photo.id}`)}
                                  alt={`Foto improvement ${defect.name}, ke-${index + 1}`}
                                  className="border-line size-16 rounded-md border object-cover"
                                />
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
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
  const [expanded, setExpanded] = useState(Boolean(defect));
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
  const result =
    drilldown.kind === 'result'
      ? drilldown.value
      : drilldown.kind === 'area'
        ? drilldown.result
        : undefined;
  const defect = drilldown.kind === 'defect' ? drilldown.value : undefined;
  const checklists = useDashboardChecklists(filters, result, defect);
  const scope =
    drilldown.kind === 'result'
      ? `Process ${drilldown.value === 'OK' ? 'OK' : 'NOT OK'}`
      : drilldown.kind === 'defect'
        ? `Defect ${drilldown.value}`
        : drilldown.kind === 'area' && drilldown.factory && drilldown.result === 'NOT_OK'
          ? `${drilldown.factory} · ${drilldown.value} · NOT OK`
          : drilldown.kind === 'area' && drilldown.result === 'NOT_OK'
            ? `Area ${drilldown.value} · NOT OK`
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
            <ChecklistGroup
              key={`${row.area}-${row.process}-${row.title}-${defect ?? ''}`}
              row={row}
              filters={filters}
              result={result}
              defect={defect}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

const DASHBOARD_SECTION_TABS: { value: DashboardSection; label: string }[] = [
  { value: 'CUT_TO_BOX', label: 'Cut to Box' },
  { value: 'BOTTOM_HOTPRESS', label: 'Hot Press' },
  { value: 'BOTTOM_STOCKFIT', label: 'Stockfit' },
  { value: 'BOTTOM_ROLLING_COMPOUND', label: 'Rolling Compound' },
  { value: 'INHOUSE', label: 'Inhouse' },
  { value: 'INCOMING_MATERIAL', label: 'Incoming Material' },
];

export function DashboardViewPage() {
  const me = useMe();
  const [filters, setFilters] = useState<DashboardFilters>({
    section: 'CUT_TO_BOX',
    from: '',
    to: '',
    factory: '',
    area: '',
    cell: '',
    rqc: '',
    model: '',
    result: '',
  });
  const [drilldown, setDrilldown] = useState<Drilldown>(null);
  const overview = useOverview(filters);
  const data = overview.data;
  const factoryOptions = [...new Set([...(data?.factories ?? []), ...(filters.factory ? [filters.factory] : [])])];
  const cellOptions = [...new Set([
    ...(data?.cellOptions ?? []),
    ...(filters.cell ? [Number(filters.cell)] : []),
  ])].sort((a, b) => a - b);
  const areaOptions = [...new Set([...(data?.areaOptions ?? []), ...(filters.area ? [filters.area] : [])])];
  const modelOptions = [...new Set([...(data?.modelOptions ?? []), ...(filters.model ? [filters.model] : [])])];
  const rqcOptions = [...(data?.rqcOptions ?? [])];
  if (filters.rqc && !rqcOptions.some((item) => item.nik === filters.rqc)) {
    rqcOptions.push({ nik: filters.rqc, name: filters.rqc });
  }
  const activeFilters = [
    ...(filters.from || filters.to
      ? [`Tanggal: ${filters.from || data?.from || ''} – ${filters.to || data?.to || ''}`]
      : []),
    ...(filters.factory ? [`Factory: ${filters.factory}`] : []),
    ...(filters.cell ? [`Cell ${String(filters.cell).padStart(2, '0')}`] : []),
    ...(filters.area ? [`Area: ${filters.area}`] : []),
    ...(filters.model ? [`Model: ${filters.model}`] : []),
    ...(filters.rqc
      ? [`RQC: ${data?.rqcOptions.find((item) => item.nik === filters.rqc)?.name ?? filters.rqc}`]
      : []),
    ...(filters.result ? [`Hasil: ${filters.result === 'NOT_OK' ? 'NOT OK' : 'OK'}`] : []),
  ];

  const selectResult = (value: Result) => {
    const selected = filters.result === value ? '' : value;
    setFilters((current) => ({ ...current, result: selected }));
    setDrilldown(
      selected
        ? { kind: 'result', value: selected }
        : drilldown?.kind === 'result'
          ? null
          : drilldown,
    );
  };

  const selectFactory = (factory: string) => {
    const selected = filters.factory === factory ? '' : factory;
    setFilters((current) => ({ ...current, factory: selected }));
    setDrilldown(selected ? { kind: 'factory', value: selected } : null);
  };

  const selectArea = (area: string) => {
    const selected = filters.area === area ? '' : area;
    setFilters((current) => ({ ...current, area: selected }));
    setDrilldown(selected ? { kind: 'area', value: selected } : null);
  };

  const selectTopAreaByFactory = (factory: string, area: string) => {
    const togglingOff =
      filters.factory === factory && filters.area === area && filters.result === 'NOT_OK';
    if (togglingOff) {
      setFilters((current) => ({ ...current, factory: '', area: '', result: '' }));
      setDrilldown(null);
      return;
    }
    setFilters((current) => ({ ...current, factory, area, result: 'NOT_OK' }));
    setDrilldown({ kind: 'area', value: area, factory, result: 'NOT_OK' });
  };

  const selectDefect = (defect: string) =>
    setDrilldown({
      kind: 'defect',
      value: defect,
      ...(drilldown?.kind === 'factory' || drilldown?.kind === 'area'
        ? {
            parent: {
              kind: drilldown.kind,
              value: drilldown.value,
              ...(drilldown.kind === 'area' && drilldown.factory
                ? { factory: drilldown.factory }
                : {}),
              ...(drilldown.kind === 'area' && drilldown.result
                ? { result: drilldown.result }
                : {}),
            },
          }
        : {}),
    });

  const clearDrilldown = () => {
    setFilters((current) => {
      if (drilldown?.kind === 'result') return { ...current, result: '' };
      if (drilldown?.kind === 'factory') return { ...current, factory: '' };
      if (drilldown?.kind === 'area') {
        return {
          ...current,
          area: '',
          ...(drilldown.factory ? { factory: '' } : {}),
          ...(drilldown.result ? { result: '' } : {}),
        };
      }
      if (
        drilldown?.kind === 'defect' &&
        drilldown.parent?.kind === 'factory' &&
        current.factory === drilldown.parent.value
      ) {
        return { ...current, factory: '' };
      }
      if (
        drilldown?.kind === 'defect' &&
        drilldown.parent?.kind === 'area' &&
        current.area === drilldown.parent.value
      ) {
        return {
          ...current,
          area: '',
          ...(drilldown.parent.factory ? { factory: '' } : {}),
          ...(drilldown.parent.result ? { result: '' } : {}),
        };
      }
      return current;
    });
    setDrilldown(null);
  };

  return (
    <>
      <header className="bg-brand pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-4 pb-3">
          <h1 className="mr-auto text-xl font-bold">Dashboard RQC Checklist</h1>
          {me.data?.role === 'ADMIN' ? (
            <Link to="/admin" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
              Kembali ke Admin Dashboard
            </Link>
          ) : me.data?.role === 'SPV' ? (
            <div className="flex items-center gap-2">
              <Link to="/" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
                Home
              </Link>
              <Link to="/admin" className="rounded-lg border border-white/40 px-3 py-2 text-sm">
                All Report
              </Link>
            </div>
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

      <main className="bg-canvas relative mx-auto -mt-3 min-h-dvh max-w-3xl space-y-4 overflow-x-hidden rounded-t-2xl px-4 pt-5 pb-16">
        <nav
          aria-label="Menu area dashboard"
          className="flex flex-wrap gap-2"
        >
          {DASHBOARD_SECTION_TABS.map((tab) => {
            const active = filters.section === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilters((current) => ({
                    section: tab.value,
                    from: current.from,
                    to: current.to,
                    factory: '',
                    area: '',
                    cell: '',
                    rqc: '',
                    model: '',
                    result: '',
                  }));
                  setDrilldown(null);
                }}
                className={cn(
                  'min-h-10 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors',
                  active
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line bg-surface text-ink hover:border-accent hover:text-accent',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="from" className={labelClass}>
              Dari
            </label>
            <input
              id="from"
              type="date"
              className={cn(inputClass, filters.from && 'border-accent ring-1 ring-accent/30')}
              value={filters.from || data?.from || ''}
              max={filters.to || data?.to}
              onChange={(event) =>
                setFilters((current) => ({ ...current, from: event.target.value }))
              }
            />
          </div>
          <div>
            <label htmlFor="to" className={labelClass}>
              Sampai
            </label>
            <input
              id="to"
              type="date"
              className={cn(inputClass, filters.to && 'border-accent ring-1 ring-accent/30')}
              value={filters.to || data?.to || ''}
              min={filters.from || data?.from}
              onChange={(event) =>
                setFilters((current) => ({ ...current, to: event.target.value }))
              }
            />
          </div>
          <div>
            <label htmlFor="factory" className={labelClass}>
              Factory
            </label>
            <select
              id="factory"
              className={cn(
                inputClass,
                filters.factory && 'border-accent ring-1 ring-accent/30',
              )}
              value={filters.factory}
              onChange={(event) => selectFactory(event.target.value)}
            >
              <option value="">Semua Factory</option>
              {factoryOptions.map((name) => (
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
              className={cn(inputClass, filters.cell && 'border-accent ring-1 ring-accent/30')}
              value={filters.cell}
              onChange={(event) =>
                setFilters((current) => ({ ...current, cell: event.target.value }))
              }
            >
              <option value="">Semua Cell</option>
              {cellOptions.map((number) => (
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
              className={cn(inputClass, filters.area && 'border-accent ring-1 ring-accent/30')}
              value={filters.area}
              onChange={(event) => selectArea(event.target.value)}
            >
              <option value="">Semua Area</option>
              {areaOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="model" className={labelClass}>
              Model
            </label>
            <select
              id="model"
              className={cn(inputClass, filters.model && 'border-accent ring-1 ring-accent/30')}
              value={filters.model}
              onChange={(event) =>
                setFilters((current) => ({ ...current, model: event.target.value }))
              }
            >
              <option value="">Semua Model</option>
              {modelOptions.map((name) => (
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
              className={cn(inputClass, filters.rqc && 'border-accent ring-1 ring-accent/30')}
              value={filters.rqc}
              onChange={(event) =>
                setFilters((current) => ({ ...current, rqc: event.target.value }))
              }
            >
              <option value="">Semua RQC</option>
              {rqcOptions.map((rqc) => (
                <option key={rqc.nik} value={rqc.nik}>
                  {rqc.name} ({rqc.nik})
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeFilters.length > 0 && (
          <div
            aria-label="Filter aktif"
            className="bg-accent-soft flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs"
          >
            <span className="text-accent font-bold">Filter aktif:</span>
            {activeFilters.map((filter) => (
              <span
                key={filter}
                className="border-accent/30 bg-surface rounded-full border px-2 py-1 font-medium"
              >
                {filter}
              </span>
            ))}
          </div>
        )}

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
                active={filters.result === 'OK'}
                onClick={() => selectResult('OK')}
              />
              <SummaryCard
                result="NOT_OK"
                counts={data.summary}
                active={filters.result === 'NOT_OK'}
                onClick={() => selectResult('NOT_OK')}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <TopFactoryChart
                rows={data.factoryContributions}
                selected={filters.factory}
                onSelect={selectFactory}
              />
              <TopAreaByFactoryChart
                groups={data.factoryAreas ?? []}
                selectedFactory={filters.factory}
                selectedArea={filters.area}
                resultFilter={filters.result}
                onSelect={selectTopAreaByFactory}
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
                <li>OK % = OK / (OK + Not OK) × 100%</li>
                <li>Not OK % = Not OK / (OK + Not OK) × 100%</li>
                <li>Top Factory menampilkan persentase OK dan Not OK per Factory.</li>
                <li>Top Area NOT OK per Factory menampilkan persentase Not OK per Area di tiap Factory.</li>
                <li>Defect Rate = Qty Defect / Qty Checking Validasi (10 pcs/prs per point validasi) × 100%.</li>
                <li>Point NA tidak masuk perhitungan persentase OK/Not OK.</li>
              </ul>
            </details>
          </>
        )}
      </main>
    </>
  );
}
