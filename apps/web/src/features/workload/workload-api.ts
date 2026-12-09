import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiSuccess, ChecklistDto, TodayDto } from '@rqc/shared';
import type {
  CellSelection,
  UpdateCellInput,
  UpdateFindingInput,
  UpdateItemInput,
} from '@rqc/validation';

import { apiRequest } from '@/lib/api-client';

export const TODAY_KEY = ['workload', 'today'] as const;
export const HISTORY_KEY = ['workload', 'history'] as const;
export const checklistKey = (id: string) => ['workload', 'checklist', id] as const;

function send<T = ChecklistDto>(method: string, path: string, body?: object | FormData) {
  return apiRequest<T>(`/workload/${path}`, {
    method,
    body: body instanceof FormData ? body : body && JSON.stringify(body),
    // Unggah foto lewat jaringan pabrik bisa lama.
    timeoutMs: body instanceof FormData ? 60_000 : undefined,
  });
}

export const workloadApi = {
  addCells: (cells: CellSelection[]) => send('POST', 'daily', { cells }),
  removeCell: (id: string) => send<ChecklistDto | null>('DELETE', `cells/${id}`),
  updateCell: (id: string, input: UpdateCellInput) => send('PATCH', `cells/${id}`, input),
  updateItem: (id: string, input: UpdateItemInput) => send('PATCH', `items/${id}`, input),
  addFinding: (itemId: string) => send('POST', `items/${itemId}/findings`),
  updateFinding: (id: string, input: UpdateFindingInput) => send('PATCH', `findings/${id}`, input),
  removeFinding: (id: string) => send('DELETE', `findings/${id}`),
  addPhoto: (findingId: string, photo: File) => {
    const form = new FormData();
    form.set('photo', photo);
    return send('POST', `findings/${findingId}/photos`, form);
  },
  removePhoto: (id: string) => send('DELETE', `photos/${id}`),
  submit: (checklistId: string) => send('POST', `daily/${checklistId}/submit`),
};

export function useToday(enabled = true) {
  return useQuery({
    queryKey: TODAY_KEY,
    queryFn: async ({ signal }) =>
      (await apiRequest<TodayDto>('/workload/today', { signal })).data,
    enabled,
  });
}

export function useChecklist(id: string) {
  return useQuery({
    queryKey: checklistKey(id),
    queryFn: async ({ signal }) =>
      (await apiRequest<ChecklistDto>(`/workload/daily/${id}`, { signal })).data,
  });
}

export function storeChecklist(queryClient: QueryClient, checklist: ChecklistDto): void {
  queryClient.setQueryData(checklistKey(checklist.id), checklist);
  queryClient.setQueryData<TodayDto>(TODAY_KEY, (today) =>
    today && today.date === checklist.date ? { ...today, checklist } : today,
  );
  void queryClient.invalidateQueries({ queryKey: HISTORY_KEY });
}

/** Semua perubahan checklist mengembalikan checklist terbaru dari server. */
export function useChecklistMutation<TInput>(
  request: (input: TInput) => Promise<ApiSuccess<ChecklistDto>>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    // Satu scope: dikirim berurutan, sehingga respons lama tidak menimpa yang baru.
    scope: { id: 'checklist' },
    mutationFn: async (input: TInput) => (await request(input)).data,
    onSuccess: (checklist) => storeChecklist(queryClient, checklist),
  });
}

export function useRemoveCell() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: 'checklist' },
    mutationFn: async (cellCheckId: string) => (await workloadApi.removeCell(cellCheckId)).data,
    onSuccess: (checklist) => {
      if (checklist) return storeChecklist(queryClient, checklist);
      // Cell terakhir dihapus: checklist hari itu ikut hilang.
      void queryClient.invalidateQueries({ queryKey: ['workload'] });
    },
  });
}
