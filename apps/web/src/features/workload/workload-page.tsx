import {
  canAccessChecklistType,
  checklistMenuByType,
  checklistMenuForArea,
  isAllArea,
  isBottomBuilding,
  isInhouseBuilding,
} from '@rqc/shared';
import { useLocation } from 'react-router';

import { UnavailablePage } from '@/components/feedback/unavailable-page';
import { useMe } from '@/features/auth/use-auth';
import { errorMessage } from '@/lib/api-client';

import { CellPicker } from './cell-picker';
import { ChecklistView } from './checklist-view';
import { formatDate } from './format';
import { QueryState } from './query-state';
import { useChecklistMutation, useToday, workloadApi } from './workload-api';

export function WorkloadPage() {
  const { data: user } = useMe();
  const { search } = useLocation();
  const isRqc = user?.role === 'RQC';
  const canSwitch =
    isRqc &&
    (isAllArea(user?.area) ||
      isBottomBuilding(user?.building) ||
      isInhouseBuilding(user?.building));
  const parsedRequested = checklistMenuByType(new URLSearchParams(search).get('type'));
  const requestedMenu =
    parsedRequested && canAccessChecklistType(user?.area, user?.building, parsedRequested.type)
      ? parsedRequested
      : null;
  const menu = isRqc ? (requestedMenu ?? checklistMenuForArea(user?.area, user?.building)) : null;
  const today = useToday(isRqc && menu !== null, canSwitch ? menu?.type : undefined);
  const addCells = useChecklistMutation(workloadApi.addCells);

  if (!isRqc) {
    return <UnavailablePage title="Khusus RQC" note="Akun ini tidak mengisi Daily Checklist." />;
  }
  if (!menu) {
    return (
      <UnavailablePage
        title="Checklist tidak tersedia"
        note={`Area ${user?.area || 'Anda'} tidak menggunakan checklist ini.`}
      />
    );
  }
  if (!today.data) {
    return <QueryState error={today.error} onRetry={() => void today.refetch()} />;
  }

  const { date, checklist, factories } = today.data;
  if (checklist) return <ChecklistView checklist={checklist} factories={factories} />;

  return (
    <section>
      <p className="text-muted text-sm font-semibold">{menu.label}</p>
      <p className="font-semibold">{formatDate(date)}</p>
      <h2 className="mt-4 mb-3 text-lg font-bold">Pilih Factory dan Cell</h2>
      <CellPicker
        factories={factories}
        areaLabel={canSwitch ? menu.label : user?.area || undefined}
        submitLabel="Mulai checklist"
        pending={addCells.isPending}
        onSubmit={(cells) => addCells.mutate({ cells, checklistType: menu.type })}
      />
      {addCells.error && (
        <p role="alert" className="text-fail mt-2 text-sm">
          {errorMessage(addCells.error)}
        </p>
      )}
    </section>
  );
}
