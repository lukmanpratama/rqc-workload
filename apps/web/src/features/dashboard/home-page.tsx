import { formatCell, type TodayDto } from '@rqc/shared';
import { Link } from 'react-router';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronRightIcon, ClipboardCheckIcon, QrCodeIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { countComplete, formatDate, formatTime, itemsOf } from '@/features/workload/format';
import { QueryState } from '@/features/workload/query-state';
import { useToday } from '@/features/workload/workload-api';

function TodayPanel({ today: { date, checklist } }: { today: TodayDto }) {
  const items = checklist?.cells.flatMap(itemsOf) ?? [];
  const done = countComplete(items);
  const submitted = checklist?.status === 'SUBMITTED';

  const action = !checklist ? 'Mulai checklist' : submitted ? 'Lihat checklist' : 'Lanjutkan checklist';

  return (
    <section aria-labelledby="today-heading" className="border-line bg-surface rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="today-heading" className="font-bold">
            Checklist hari ini
          </h2>
          <p className="text-muted text-sm">{formatDate(date)}</p>
        </div>
        {!checklist ? (
          <Badge tone="neutral">Belum dimulai</Badge>
        ) : submitted ? (
          <Badge tone="ok">
            Terkirim{checklist.submittedAt && ` ${formatTime(checklist.submittedAt)}`}
          </Badge>
        ) : (
          <Badge tone="info">Sedang diisi</Badge>
        )}
      </div>

      {checklist && (
        <div className="mt-3">
          <p className="text-sm font-semibold">
            {done} / {items.length} point lengkap
          </p>
          <div aria-hidden="true" className="bg-line mt-1 h-2 overflow-hidden rounded-full">
            <div
              className={submitted ? 'bg-ok h-full' : 'bg-accent h-full'}
              style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      <h3 className="text-muted mt-4 text-sm font-medium">Assignment Factory / Cell</h3>
      {checklist ? (
        <ul className="mt-1 flex flex-wrap gap-2">
          {checklist.cells.map((cell) => (
            <li
              key={cell.id}
              className="bg-accent-soft text-accent rounded-full px-3 py-1 text-sm font-semibold"
            >
              {cell.factoryName} · {formatCell(cell.cellNumber)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm">Belum dipilih. Dipilih saat memulai checklist.</p>
      )}

      <Button asChild className="mt-4 w-full">
        <Link to="/workload">{action}</Link>
      </Button>
    </section>
  );
}

export function HomePage() {
  const { data: user } = useMe();
  const isRqc = user?.role === 'RQC';
  const today = useToday(isRqc);

  if (!user) return null;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-lg font-bold">{user.name}</p>
        <p className="text-muted text-sm">
          NIK {user.nik} · {user.role}
        </p>
      </div>

      {!isRqc ? (
        <p className="border-line bg-surface rounded-xl border p-4 text-sm">
          Akun {user.role} belum memiliki menu. Monitoring checklist RQC belum tersedia.
        </p>
      ) : (
        <>
          {today.data ? (
            <TodayPanel today={today.data} />
          ) : (
            <QueryState error={today.error} onRetry={() => void today.refetch()} />
          )}

          <section aria-labelledby="menu-heading">
            <h2 id="menu-heading" className="mb-2 font-bold">
              Report Menu
            </h2>
            <Link
              to="/workload"
              className="border-accent/25 bg-accent-soft flex items-center gap-3 rounded-xl border p-3"
            >
              <span className="bg-accent text-accent-ink flex size-11 items-center justify-center rounded-lg">
                <ClipboardCheckIcon />
              </span>
              <span className="mr-auto">
                <span className="block font-bold">RQC Checklist</span>
                <span className="text-muted block text-sm">Daily Checklist RQC</span>
              </span>
              <ChevronRightIcon className="text-accent" />
            </Link>
            <Link
              to="/md-calibration"
              className="border-accent/25 bg-accent-soft mt-2 flex items-center gap-3 rounded-xl border p-3"
            >
              <span className="bg-accent text-accent-ink flex size-11 items-center justify-center rounded-lg">
                <QrCodeIcon />
              </span>
              <span className="mr-auto">
                <span className="block font-bold">MD Calibration</span>
                <span className="text-muted block text-sm">Scan QR dan isi checklist kalibrasi</span>
              </span>
              <ChevronRightIcon className="text-accent" />
            </Link>
          </section>
        </>
      )}
    </div>
  );
}
