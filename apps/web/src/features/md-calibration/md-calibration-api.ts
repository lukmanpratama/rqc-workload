import type {
  ApiSuccess,
  MdCalibrationHistoryDto,
  MdCalibrationMachineDto,
  MdCalibrationSessionDto,
  MdMachineLookupDto,
} from '@rqc/shared';
import type { MdCalibrationSlotDraftInput, MdCalibrationSlotInput } from '@rqc/validation';

import { apiRequest } from '@/lib/api-client';

async function send<T>(method: string, path: string, body?: object | FormData): Promise<T> {
  const response = await apiRequest<T>(`/md-calibration/${path}`, {
    method,
    body: body instanceof FormData ? body : body && JSON.stringify(body),
    timeoutMs: body instanceof FormData ? 60_000 : undefined,
  });
  return response.data;
}

export const mdCalibrationApi = {
  listToday: async () =>
    (await apiRequest<MdCalibrationMachineDto[]>('/md-calibration/machines/today')).data,
  lookup: async (code: string) =>
    (
      await apiRequest<MdMachineLookupDto>(
        `/md-calibration/machines/${encodeURIComponent(code)}`,
      )
    ).data,
  createSession: (machineId: string) =>
    send<MdCalibrationSessionDto>('POST', 'sessions', { machineId }),
  deleteSession: (sessionId: string) =>
    send<{ id: string }>('DELETE', `sessions/${sessionId}`),
  startSlot: (slotId: string) =>
    send<MdCalibrationSessionDto>('POST', `slots/${slotId}/start`),
  saveSlotDraft: (slotId: string, input: MdCalibrationSlotDraftInput) =>
    send<MdCalibrationSessionDto>('PATCH', `slots/${slotId}/draft`, input),
  submitSlot: (slotId: string, input: MdCalibrationSlotInput) =>
    send<MdCalibrationSessionDto>('PATCH', `slots/${slotId}`, input),
  addPhoto: (slotId: string, photo: File) => {
    const form = new FormData();
    form.set('photo', photo);
    return send<MdCalibrationSessionDto>('POST', `slots/${slotId}/photos`, form);
  },
  history: (
    params: { from: string; to: string; status: string; page: number },
    signal?: AbortSignal,
  ): Promise<ApiSuccess<MdCalibrationHistoryDto[]>> => {
    const query = new URLSearchParams(
      Object.entries(params)
        .filter(([, value]) => value !== '')
        .map(([key, value]) => [key, String(value)]),
    );
    return apiRequest<MdCalibrationHistoryDto[]>(`/md-calibration/history?${query}`, { signal });
  },
};
