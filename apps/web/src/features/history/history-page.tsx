import { useQuery } from '@tanstack/react-query';
import { type ChecklistStatus, type ChecklistSummaryDto, formatCell } from '@rqc/shared';
import { useState } from 'react';
import { Link } from 'react-router';

import { UnavailablePage } from '@/components/feedback/unavailable-page';
import { inputClass, labelClass } from '@/components/forms/field-styles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronRightIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { formatDate } from '@/features/workload/format';
import { QueryState } from '@/features/workload/query-state';
import { HISTORY_KEY } from '@/features/workload/workload-api';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const STATUS_OPTIONS: { value: ChecklistStatus | ''; label: string }[] = [
  { value: '', label: 'Semua' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SUBMITTED', label: 'Terkirim' },
];

function HistoryRow({ row }: { row: ChecklistSummaryDto }) {
  const submitted = row.status === 'SUBMITTED';

  return (
    <li>
      <Link to={`/history/${row.id}`} className="flex items-center gap-3 p-3">
        <span className="mr-auto min-w-0">
          <span className="block font-semibold">{formatDate(row.date)}</span>
          <span className="text-muted block text-sm">
            {row.cells
              .map((cell) => `${cell.factoryName} · ${formatCell(cell.cellNumber)}`)
              .join(', ')}
          </span>
          <span className="text-muted block text-xs">
            {row.completedPoints} / {row.totalPoints} point
            {row.notOkPoints > 0 && (
              <span className="text-fail font-semibold"> · {row.notOkPoints} NOT OK</span>
            )}
          </span>
        </span>
        <Badge tone={submitted ? 'ok' : 'info'}>{submitted ? 'Terkirim' : 'Draft'}</Badge>
        <ChevronRightIcon className="text-muted size-5" />
      </Link>
    </li>
  );
}

export function HistoryPage() {
  const { data: user } = useMe();
  const isRqc = user?.role === 'RQC';
  const [filter, setFilter] = useState({ from: '', to: '', status: '', page: 1 });
  // Mengubah filter selalu kembali ke halaman pertama.
  const change = (patch: Partial<typeof filter>) => setFilter({ ...filter, page: 1, ...patch });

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
    enabled: isRqc,
  });

  if (!isRqc) {
    return <UnavailablePage title="Khusus RQC" note="Akun ini tidak memiliki riwayat checklist." />;
  }

  const totalPages = history.data?.meta?.totalPages ?? 1;

  return (
    <div className="space-y-4">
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

      <div role="group" aria-label="Status" className="grid grid-cols-3 gap-2">
        {STATUS_OPTIONS.map((option) => (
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

      {!history.data ? (
        <QueryState error={history.error} onRetry={() => void history.refetch()} />
      ) : history.data.data.length === 0 ? (
        <p className="text-muted">Tidak ada checklist pada filter ini.</p>
      ) : (
        <ul className="border-line bg-surface divide-line divide-y rounded-xl border">
          {history.data.data.map((row) => (
            <HistoryRow key={row.id} row={row} />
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
