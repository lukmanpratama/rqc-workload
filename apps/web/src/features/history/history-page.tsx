import { useQuery } from '@tanstack/react-query';
import {
  checklistMenuByType,
  type ChecklistStatus,
  type ChecklistSummaryDto,
  type MdCalibrationHistoryDto,
  type MdCalibrationSlotStatus,
  formatCell,
} from '@rqc/shared';
import { useState } from 'react';
import { Link } from 'react-router';

import { UnavailablePage } from '@/components/feedback/unavailable-page';
import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronDownIcon, ChevronRightIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { mdCalibrationApi } from '@/features/md-calibration/md-calibration-api';
import { formatDate } from '@/features/workload/format';
import { QueryState } from '@/features/workload/query-state';
import { HISTORY_KEY } from '@/features/workload/workload-api';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type ReportKind = 'workload' | 'md-calibration';

const REPORT_TABS: { value: ReportKind; label: string }[] = [
  { value: 'workload', label: 'RQC Checklist' },
  { value: 'md-calibration', label: 'MD Calibration' },
];

const WORKLOAD_STATUS_OPTIONS: { value: ChecklistStatus | ''; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SUBMITTED', label: 'Terkirim' },
];

const CALIBRATION_STATUS_OPTIONS: { value: MdCalibrationSlotStatus | ''; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'NOT_STARTED', label: 'Belum dimulai' },
  { value: 'IN_PROGRESS', label: 'Berjalan' },
  { value: 'SUBMITTED', label: 'Selesai' },
];

function calibrationStatusMeta(status: MdCalibrationSlotStatus) {
  if (status === 'SUBMITTED') return { tone: 'ok' as const, label: 'Selesai' };
  if (status === 'IN_PROGRESS') return { tone: 'info' as const, label: 'Berjalan' };
  return { tone: 'neutral' as const, label: 'Belum dimulai' };
}

function formatResult(value: string | null): string {
  if (value === 'NOT_OK') return 'NOT OK';
  return value ?? '—';
}

function ChecklistReportRow({
  row,
  expanded,
  onToggle,
}: {
  row: ChecklistSummaryDto;
  expanded: boolean;
  onToggle: () => void;
}) {
  const submitted = row.status === 'SUBMITTED';
  const areaLabel = checklistMenuByType(row.checklistType)?.label;

  return (
    <li>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex w-full items-center gap-3 p-3 text-left"
      >
        <span className="mr-auto min-w-0">
          <span className="block font-semibold">{formatDate(row.date)}</span>
          {areaLabel && (
            <span className="text-accent block text-xs font-semibold">{areaLabel}</span>
          )}
          <span className="text-muted block text-xs">
            {row.cells.length} Cell · {row.completedPoints} / {row.totalPoints} point
            {row.notOkPoints > 0 && (
              <span className="text-fail font-semibold"> · {row.notOkPoints} NOT OK</span>
            )}
          </span>
        </span>
        <Badge tone={submitted ? 'ok' : 'info'}>{submitted ? 'Terkirim' : 'Draft'}</Badge>
        <ChevronDownIcon className={cn('text-muted size-5 transition-transform', expanded && 'rotate-180')} />
      </button>

      {expanded && (
        <ul className="border-line bg-canvas/50 divide-line divide-y border-t">
          {row.cells.map((cell) => {
            const cellSubmitted = cell.submittedAt !== null;
            return (
              <li key={cell.id}>
                <Link
                  to={`/history/${row.id}?cell=${encodeURIComponent(cell.id)}`}
                  className="flex items-center gap-3 py-2.5 pr-3 pl-5"
                >
                  <span className="mr-auto min-w-0">
                    <span className="block text-sm font-semibold">
                      {cell.factoryName} · {formatCell(cell.cellNumber)}
                    </span>
                    <span className="text-muted block text-xs">
                      {cell.completedPoints} / {cell.totalPoints} point
                      {cell.notOkPoints > 0 && (
                        <span className="text-fail font-semibold"> · {cell.notOkPoints} NOT OK</span>
                      )}
                    </span>
                  </span>
                  <Badge tone={cellSubmitted ? 'ok' : 'info'}>
                    {cellSubmitted ? 'Terkirim' : 'Draft'}
                  </Badge>
                  <ChevronRightIcon className="text-muted size-4" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

interface CalibrationDateGroup {
  date: string;
  items: MdCalibrationHistoryDto[];
  totalPoints: number;
  completedPoints: number;
  notOkPoints: number;
  status: MdCalibrationSlotStatus;
}

function groupCalibrationByDate(items: MdCalibrationHistoryDto[]): CalibrationDateGroup[] {
  const groups = new Map<string, MdCalibrationHistoryDto[]>();
  for (const item of items) {
    const current = groups.get(item.date) ?? [];
    current.push(item);
    groups.set(item.date, current);
  }
  return [...groups.entries()].map(([date, entries]) => {
    const totalPoints = entries.reduce((sum, entry) => sum + entry.totalPoints, 0);
    const completedPoints = entries.reduce((sum, entry) => sum + entry.completedPoints, 0);
    const notOkPoints = entries.reduce((sum, entry) => sum + entry.notOkPoints, 0);
    const status: MdCalibrationSlotStatus = entries.every((entry) => entry.status === 'SUBMITTED')
      ? 'SUBMITTED'
      : entries.some((entry) => entry.status !== 'NOT_STARTED')
        ? 'IN_PROGRESS'
        : 'NOT_STARTED';
    return { date, items: entries, totalPoints, completedPoints, notOkPoints, status };
  });
}

function CalibrationReportRow({
  group,
  expanded,
  onToggle,
}: {
  group: CalibrationDateGroup;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [expandedMachineId, setExpandedMachineId] = useState<string | null>(null);
  const badge = calibrationStatusMeta(group.status);

  return (
    <li>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex w-full items-center gap-3 p-3 text-left"
      >
        <span className="mr-auto min-w-0">
          <span className="block font-semibold">{formatDate(group.date)}</span>
          <span className="text-muted block text-xs">
            {group.items.length} Mesin · {group.completedPoints} / {group.totalPoints} point
            {group.notOkPoints > 0 && (
              <span className="text-fail font-semibold"> · {group.notOkPoints} NOT OK</span>
            )}
          </span>
        </span>
        <Badge tone={badge.tone}>{badge.label}</Badge>
        <ChevronDownIcon className={cn('text-muted size-5 transition-transform', expanded && 'rotate-180')} />
      </button>

      {expanded && (
        <ul className="border-line bg-canvas/50 divide-line divide-y border-t">
          {group.items.map((entry) => {
            const machineOpen = expandedMachineId === entry.id;
            const entryBadge = calibrationStatusMeta(entry.status);
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-expanded={machineOpen}
                  onClick={() => setExpandedMachineId(machineOpen ? null : entry.id)}
                  className="flex w-full items-center gap-3 py-2.5 pr-3 pl-5 text-left"
                >
                  <span className="mr-auto min-w-0">
                    <span className="block text-sm font-semibold">
                      {entry.machine.serialNumber} ·{' '}
                      {entry.machine.factory ?? entry.machine.building ?? 'Mesin'}
                      {entry.machine.cell ? ` · ${entry.machine.cell}` : ''}
                    </span>
                    <span className="text-muted block text-xs">
                      {entry.completedPoints} / {entry.totalPoints} point
                      {entry.notOkPoints > 0 && (
                        <span className="text-fail font-semibold">
                          {' '}
                          · {entry.notOkPoints} NOT OK
                        </span>
                      )}
                    </span>
                  </span>
                  <Badge tone={entryBadge.tone}>{entryBadge.label}</Badge>
                  <ChevronDownIcon
                    className={cn('text-muted size-4 transition-transform', machineOpen && 'rotate-180')}
                  />
                </button>

                {machineOpen && (
                  <ul className="border-line bg-surface divide-line divide-y border-t px-5 py-1 text-xs">
                    {entry.session.slots.map((slot) => {
                      const slotDone = [
                        slot.acrylic,
                        slot.ferrous,
                        slot.ferrousAcrylic,
                        slot.nonFerrous,
                        slot.conditionalMachine,
                      ].filter((value) => value !== null).length;
                      const slotBadge = calibrationStatusMeta(slot.status);
                      return (
                        <li key={slot.id} className="space-y-1 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">
                              {slot.startTime}–{slot.endTime} · {slotDone} / 5 point
                            </span>
                            <Badge tone={slotBadge.tone}>{slotBadge.label}</Badge>
                          </div>
                          {slotDone > 0 && (
                            <p className="text-muted">
                              Acrylic: {formatResult(slot.acrylic)} · Ferrous:{' '}
                              {formatResult(slot.ferrous)} · F&A:{' '}
                              {formatResult(slot.ferrousAcrylic)} · Non Ferrous:{' '}
                              {formatResult(slot.nonFerrous)} · Mesin:{' '}
                              {formatResult(slot.conditionalMachine)}
                            </p>
                          )}
                          {slot.remarks && <p className="text-ink">Remarks: {slot.remarks}</p>}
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
  );
}

export function HistoryPage() {
  const { data: user } = useMe();
  const isRqc = user?.role === 'RQC';
  const [report, setReport] = useState<ReportKind>('workload');
  const [filter, setFilter] = useState({ from: '', to: '', status: '', page: 1 });
  const [expandedReportKey, setExpandedReportKey] = useState<string | null>(null);
  // Mengubah filter selalu kembali ke halaman pertama.
  const change = (patch: Partial<typeof filter>) => {
    setFilter({ ...filter, page: 1, ...patch });
    setExpandedReportKey(null);
  };

  const history = useQuery({
    queryKey: [...HISTORY_KEY, filter],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams(
        Object.entries(filter)
          .filter(([, value]) => value !== '')
          .map(([key, value]) => [key, String(value)]),
      );
      return apiRequest<ChecklistSummaryDto[]>(`/workload/history?${query}`, { signal });
    },
    enabled: isRqc && report === 'workload',
  });

  const calibrationHistory = useQuery({
    queryKey: ['md-calibration', 'history', filter],
    queryFn: ({ signal }) => mdCalibrationApi.history(filter, signal),
    enabled: isRqc && report === 'md-calibration',
  });

  if (!isRqc) {
    return <UnavailablePage title="Khusus RQC" note="Akun ini tidak memiliki riwayat checklist." />;
  }

  const activeQuery = report === 'workload' ? history : calibrationHistory;
  const totalPages = activeQuery.data?.meta?.totalPages ?? 1;
  const statusOptions =
    report === 'workload' ? WORKLOAD_STATUS_OPTIONS : CALIBRATION_STATUS_OPTIONS;
  const calibrationGroups = calibrationHistory.data
    ? groupCalibrationByDate(calibrationHistory.data.data)
    : [];

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Pilih Report" className="grid grid-cols-2 gap-2">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={report === tab.value}
            onClick={() => {
              setReport(tab.value);
              setFilter((current) => ({ ...current, status: '', page: 1 }));
              setExpandedReportKey(null);
            }}
            className={cn(
              'min-h-11 rounded-lg border text-sm font-semibold',
              report === tab.value
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line bg-surface',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(['from', 'to'] as const).map((key) => (
          <div key={key}>
            <label htmlFor={`history-${key}`} className={labelClass}>
              {key === 'from' ? 'Dari tanggal' : 'Sampai tanggal'}
            </label>
            <input
              id={`history-${key}`}
              type="date"
              className={inputClass}
              value={filter[key]}
              onChange={(event) => change({ [key]: event.target.value })}
            />
          </div>
        ))}
      </div>

      <div
        role="group"
        aria-label="Status"
        className={cn('grid gap-2', statusOptions.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}
      >
        {statusOptions.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={filter.status === option.value}
            onClick={() => change({ status: option.value })}
            className={cn(
              'min-h-11 rounded-lg border text-sm font-semibold',
              filter.status === option.value
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line bg-surface',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {!activeQuery.data ? (
        <QueryState error={activeQuery.error} onRetry={() => void activeQuery.refetch()} />
      ) : report === 'workload' ? (
        history.data!.data.length === 0 ? (
          <p className="text-muted">Tidak ada checklist pada filter ini.</p>
        ) : (
          <ul className="border-line bg-surface divide-line divide-y rounded-xl border">
            {history.data!.data.map((row) => (
              <ChecklistReportRow
                key={row.id}
                row={row}
                expanded={expandedReportKey === row.id}
                onToggle={() =>
                  setExpandedReportKey((current) => (current === row.id ? null : row.id))
                }
              />
            ))}
          </ul>
        )
      ) : calibrationGroups.length === 0 ? (
        <p className="text-muted">Tidak ada riwayat MD Calibration pada filter ini.</p>
      ) : (
        <ul className="border-line bg-surface divide-line divide-y rounded-xl border">
          {calibrationGroups.map((group) => (
            <CalibrationReportRow
              key={group.date}
              group={group}
              expanded={expandedReportKey === group.date}
              onToggle={() =>
                setExpandedReportKey((current) => (current === group.date ? null : group.date))
              }
            />
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="outline"
            disabled={filter.page <= 1}
            onClick={() => change({ page: filter.page - 1 })}
          >
            Sebelumnya
          </Button>
          <p className="text-muted text-sm">
            {filter.page} / {totalPages}
          </p>
          <Button
            variant="outline"
            disabled={filter.page >= totalPages}
            onClick={() => change({ page: filter.page + 1 })}
          >
            Berikutnya
          </Button>
        </div>
      )}
    </div>
  );
}
