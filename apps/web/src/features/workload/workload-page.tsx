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
  const isRqc = user?.role === 'RQC';
  const today = useToday(isRqc);
  const addCells = useChecklistMutation(workloadApi.addCells);

  if (!isRqc) {
    return <UnavailablePage title="Khusus RQC" note="Akun ini tidak mengisi Daily Checklist." />;
  }
  if (!today.data) {
    return <QueryState error={today.error} onRetry={() => void today.refetch()} />;
  }

  const { date, checklist, factories } = today.data;
  if (checklist) return <ChecklistView checklist={checklist} factories={factories} />;

  return (
    <section>
      <p className="font-semibold">{formatDate(date)}</p>
      <h2 className="mt-4 mb-3 text-lg font-bold">Pilih Factory dan Cell</h2>
      <CellPicker
        factories={factories}
        submitLabel="Mulai checklist"
        pending={addCells.isPending}
        onSubmit={(cells) => addCells.mutate(cells)}
      />
      {addCells.error && (
        <p role="alert" className="text-fail mt-2 text-sm">
          {errorMessage(addCells.error)}
        </p>
      )}
    </section>
  );
}
