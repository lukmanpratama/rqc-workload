import { useLocation, useParams } from 'react-router';

import { ChecklistView } from '@/features/workload/checklist-view';
import { QueryState } from '@/features/workload/query-state';
import { useChecklist } from '@/features/workload/workload-api';

/** Draft milik sendiri masih bisa dilengkapi dan dikirim dari sini. */
export function ChecklistDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const initialCellId = new URLSearchParams(location.search).get('cell');
  const checklist = useChecklist(id);

  if (!checklist.data) {
    return <QueryState error={checklist.error} onRetry={() => void checklist.refetch()} />;
  }

  return <ChecklistView checklist={checklist.data} initialCellId={initialCellId} />;
}
