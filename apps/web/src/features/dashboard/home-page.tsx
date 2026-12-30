import { useQuery } from '@tanstack/react-query';
import {
  type ChecklistDto,
  checklistMenuByType,
  checklistMenuForArea,
  checklistMenusForArea,
  formatCell,
  type MdCalibrationMachineDto,
  showsMdCalibrationForArea,
} from '@rqc/shared';
import { useState } from 'react';
import { Link } from 'react-router';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronRightIcon, ClipboardCheckIcon, QrCodeIcon } from '@/components/ui/icons';
import { useMe } from '@/features/auth/use-auth';
import { mdCalibrationApi } from '@/features/md-calibration/md-calibration-api';
import { countComplete, formatDate, formatTime, itemsOf } from '@/features/workload/format';
import { QueryState } from '@/features/workload/query-state';
import { useToday } from '@/features/workload/workload-api';
import { cn } from '@/lib/utils';

function mdSlotDoneCount(slot: MdCalibrationMachineDto['session']['slots'][number]): number {
  return [
    slot.acrylic,
    slot.ferrous,
    slot.ferrousAcrylic,
    slot.nonFerrous,
    slot.conditionalMachine,
  ].filter((result) => result !== null).length;
}

function TodayPanel({
  date,
  checklists,
  mdMachines,
  defaultHref = '/workload',
  multiMenu = false,
}: {
  date: string;
  checklists: ChecklistDto[];
  mdMachines: MdCalibrationMachineDto[];
  defaultHref?: string;
  multiMenu?: boolean;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const hasMd = mdMachines.length > 0;
  const totalTabs = checklists.length + (hasMd ? 1 : 0);

  const isMdSelected =
    selectedKey === 'MD_CALIBRATION' || (checklists.length === 0 && hasMd);
  const checklist = isMdSelected
    ? null
    : (checklists.find((item) => item.checklistType === selectedKey) ?? checklists[0] ?? null);

  const items = checklist?.cells.flatMap(itemsOf) ?? [];
  const checklistDone = countComplete(items);
  const checklistSubmitted = checklist?.status === 'SUBMITTED';

  const mdTotal = mdMachines.reduce((sum, { session }) => sum + session.slots.length * 5, 0);
  const mdDone = mdMachines.reduce(
    (sum, { session }) =>
      sum + session.slots.reduce((slotSum, slot) => slotSum + mdSlotDoneCount(slot), 0),
    0,
  );
  const mdSubmitted =
    hasMd &&
    mdMachines.every(
      ({ session }) =>
        session.slots.length > 0 && session.slots.every((slot) => slot.status === 'SUBMITTED'),
    );

  const done = isMdSelected ? mdDone : checklistDone;
  const total = isMdSelected ? mdTotal : items.length;
  const submitted = isMdSelected ? mdSubmitted : checklistSubmitted;
  const hasActive = isMdSelected || checklist !== null;

  const action = !hasActive
    ? 'Mulai checklist'
    : isMdSelected
      ? mdSubmitted
        ? 'Lihat kalibrasi'
        : 'Lanjutkan kalibrasi'
      : checklistSubmitted
        ? 'Lihat checklist'
        : 'Lanjutkan checklist';

  const href = isMdSelected
    ? '/md-calibration'
    : checklist
      ? multiMenu
        ? `/workload?type=${checklist.checklistType}`
        : '/workload'
      : defaultHref;

  return (
    <section aria-labelledby="today-heading" className="border-line bg-surface rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="today-heading" className="font-bold">
            Checklist hari ini
          </h2>
          <p className="text-muted text-sm">{formatDate(date)}</p>
        </div>
        {!hasActive ? (
          <Badge tone="neutral">Belum dimulai</Badge>
        ) : submitted ? (
          <Badge tone="ok">
            {isMdSelected
              ? 'Selesai'
              : `Terkirim${checklist?.submittedAt ? ` ${formatTime(checklist.submittedAt)}` : ''}`}
          </Badge>
        ) : (
          <Badge tone="info">Sedang diisi</Badge>
        )}
      </div>

      {totalTabs > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Pilih checklist aktif">
          {checklists.map((item) => {
            const active = !isMdSelected && item.id === checklist?.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedKey(item.checklistType)}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors',
                  active
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-line bg-canvas text-ink hover:border-accent',
                )}
              >
                {checklistMenuByType(item.checklistType)?.label ?? item.checklistType}
              </button>
            );
          })}
          {hasMd && (
            <button
              type="button"
              aria-pressed={isMdSelected}
              onClick={() => setSelectedKey('MD_CALIBRATION')}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors',
                isMdSelected
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line bg-canvas text-ink hover:border-accent',
              )}
            >
              MD Calibration
            </button>
          )}
        </div>
      )}

      {hasActive && (
        <div className="mt-3">
          <p className="text-sm font-semibold">
            {done} / {total} point lengkap
          </p>
          <div aria-hidden="true" className="bg-line mt-1 h-2 overflow-hidden rounded-full">
            <div
              className={submitted ? 'bg-ok h-full' : 'bg-accent h-full'}
              style={{ width: `${total ? (done / total) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      <h3 className="text-muted mt-4 text-sm font-medium">
        {isMdSelected ? 'Mesin Metal Detector' : 'Assignment Factory / Cell'}
      </h3>
      {isMdSelected ? (
        <ul className="mt-1 flex flex-wrap gap-2">
          {mdMachines.map(({ machine }) => {
            const label = [machine.factory, machine.areaCalibration, machine.cell]
              .filter(Boolean)
              .join(' · ');
            return (
              <li
                key={machine.id}
                className="bg-accent-soft text-accent rounded-full px-3 py-1 text-sm font-semibold"
              >
                {label || machine.serialNumber}
              </li>
            );
          })}
        </ul>
      ) : checklist ? (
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
        <Link to={href}>{action}</Link>
      </Button>
    </section>
  );
}

export function HomePage() {
  const { data: user } = useMe();
  const isRqc = user?.role === 'RQC';
  const checklistMenus = isRqc ? checklistMenusForArea(user?.area, user?.building) : [];
  const defaultMenu = isRqc ? checklistMenuForArea(user?.area, user?.building) : null;
  const multiMenu = checklistMenus.length > 1;
  const showMdCalibration = isRqc
    ? showsMdCalibrationForArea(user?.area, user?.building)
    : false;
  const today = useToday(isRqc && checklistMenus.length > 0, defaultMenu?.type);
  const mdToday = useQuery({
    queryKey: ['md-calibration', 'today'],
    queryFn: mdCalibrationApi.listToday,
    enabled: isRqc && showMdCalibration,
  });

  if (!user) return null;

  const activeChecklists =
    today.data?.checklists && today.data.checklists.length > 0
      ? today.data.checklists
      : today.data?.checklist
        ? [today.data.checklist]
        : [];
  const byType = new Map(activeChecklists.map((item) => [item.checklistType, item] as const));

  const mdMachines = mdToday.data ?? [];
  const mdStarted = mdMachines.length > 0;
  const mdSubmitted =
    mdStarted &&
    mdMachines.every(
      ({ session }) =>
        session.slots.length > 0 && session.slots.every((slot) => slot.status === 'SUBMITTED'),
    );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-lg font-bold">{user.name}</p>
        <p className="text-muted text-sm">
          NIK {user.nik} · {user.role}
          {user.building ? ` · ${user.building}` : ''}
          {user.area ? ` · ${user.area}` : ''}
        </p>
      </div>

      {!isRqc ? (
        <section aria-labelledby="spv-menu-heading">
          <h2 id="spv-menu-heading" className="mb-2 font-bold">
            Report Menu
          </h2>
          <div className="space-y-2">
            {[
              {
                title: 'Report Stopline',
                description: 'Report belum siap karena belum ada form inputnya',
              },
              {
                title: 'Product Quality Review',
                description: 'Report belum siap karena belum ada form inputnya',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="border-line bg-surface flex items-center gap-3 rounded-xl border p-3 opacity-80"
              >
                <span className="bg-canvas text-muted flex size-11 shrink-0 items-center justify-center rounded-lg">
                  <ClipboardCheckIcon />
                </span>
                <span className="mr-auto min-w-0">
                  <span className="block font-bold">{item.title}</span>
                  <span className="text-muted block text-xs">{item.description}</span>
                </span>
                <Badge tone="neutral">Belum siap</Badge>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <>
          {(checklistMenus.length > 0 || mdStarted) &&
            (today.data || mdToday.data ? (
              <TodayPanel
                date={today.data?.date ?? new Date().toISOString().slice(0, 10)}
                checklists={activeChecklists}
                mdMachines={mdMachines}
                multiMenu={multiMenu}
                defaultHref={
                  multiMenu && defaultMenu ? `/workload?type=${defaultMenu.type}` : '/workload'
                }
              />
            ) : (
              <QueryState error={today.error} onRetry={() => void today.refetch()} />
            ))}

          <section aria-labelledby="menu-heading">
            <h2 id="menu-heading" className="mb-2 font-bold">
              Report Menu
            </h2>
            <div className="space-y-2">
              {checklistMenus.map((menu) => {
                const active = byType.get(menu.type);
                const items = active?.cells.flatMap(itemsOf) ?? [];
                const done = countComplete(items);
                const submitted = active?.status === 'SUBMITTED';

                return (
                  <Link
                    key={menu.type}
                    to={multiMenu ? `/workload?type=${menu.type}` : '/workload'}
                    className="border-accent/25 bg-accent-soft flex items-center gap-3 rounded-xl border p-3"
                  >
                    <span className="bg-accent text-accent-ink flex size-11 shrink-0 items-center justify-center rounded-lg">
                      <ClipboardCheckIcon />
                    </span>
                    <span className="mr-auto min-w-0">
                      <span className="block font-bold">{menu.label}</span>
                      <span className="text-muted block text-xs">
                        {active
                          ? `${active.cells.length} Cell · ${done} / ${items.length} point`
                          : menu.description}
                      </span>
                    </span>
                    {active ? (
                      <Badge tone={submitted ? 'ok' : 'info'}>
                        {submitted ? 'Terkirim' : 'Sedang diisi'}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Belum dimulai</Badge>
                    )}
                    <ChevronRightIcon className="text-accent shrink-0" />
                  </Link>
                );
              })}
              {showMdCalibration && (
                <Link
                  to="/md-calibration"
                  className="border-accent/25 bg-accent-soft flex items-center gap-3 rounded-xl border p-3"
                >
                  <span className="bg-accent text-accent-ink flex size-11 shrink-0 items-center justify-center rounded-lg">
                    <QrCodeIcon />
                  </span>
                  <span className="mr-auto min-w-0">
                    <span className="block font-bold">MD Calibration</span>
                    <span className="text-muted block text-xs">
                      {mdStarted
                        ? `${mdMachines.length} mesin hari ini`
                        : 'Scan QR dan isi checklist kalibrasi'}
                    </span>
                  </span>
                  {mdStarted ? (
                    <Badge tone={mdSubmitted ? 'ok' : 'info'}>
                      {mdSubmitted ? 'Selesai' : 'Sedang diisi'}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Belum dimulai</Badge>
                  )}
                  <ChevronRightIcon className="text-accent shrink-0" />
                </Link>
              )}
            </div>
            {checklistMenus.length === 0 && !showMdCalibration && (
              <p className="border-line bg-surface rounded-xl border p-4 text-sm">
                Menu report untuk area {user.area || 'Anda'} belum tersedia.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
