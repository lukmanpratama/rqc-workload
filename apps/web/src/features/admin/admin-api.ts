import {
  keepPreviousData,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { PaginationMeta } from '@rqc/shared';

import { apiRequest, apiUrl } from '@/lib/api-client';

export type Params = Record<string, string | number | undefined>;

export function queryString(params: Params): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return query.toString();
}

/** Alamat unduhan CSV; cookie sesi ikut terkirim karena ini navigasi biasa. */
export function exportUrl(path: string, params: Params = {}): string {
  return apiUrl(`/admin/${path}?${queryString(params)}`);
}

export interface Page<T> {
  items: T[];
  meta: PaginationMeta;
}

export function useAdminPage<T>(path: string, params: Params, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['admin', path, params] as QueryKey,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<Page<T>> => {
      const response = await apiRequest<T[]>(`/admin/${path}?${queryString(params)}`, { signal });
      return { items: response.data, meta: response.meta! };
    },
  });
}

export function useAdminList<T>(path: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['admin', path] as QueryKey,
    queryFn: async ({ signal }) => (await apiRequest<T[]>(`/admin/${path}`, { signal })).data,
  });
}

export function useAdminDetail<T>(path: string, id: string | null) {
  return useQuery({
    queryKey: ['admin', path, id] as QueryKey,
    enabled: id !== null,
    queryFn: async ({ signal }) => (await apiRequest<T>(`/admin/${path}/${id}`, { signal })).data,
  });
}

/** Setelah perubahan apa pun, semua daftar admin dimuat ulang. */
export function useAdminMutation<Variables, Result = unknown>(
  action: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });
}

export const adminApi = {
  create: (path: string, body: object) =>
    apiRequest(`/admin/${path}`, { method: 'POST', body: JSON.stringify(body) }),
  update: <T = unknown>(path: string, id: string | number, body: object) =>
    apiRequest<T>(`/admin/${path}/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  remove: <T = unknown>(path: string, id: string | number) =>
    apiRequest<T>(`/admin/${path}/${id}`, { method: 'DELETE' }),
  importCsv: (path: string, file: File, mode: 'append' | 'replace') => {
    const form = new FormData();
    form.set('file', file);
    return apiRequest<{ added: number; updated: number; skipped: number }>(
      `/admin/${path}/import?mode=${mode}`,
      { method: 'POST', body: form, timeoutMs: 180_000 },
    );
  },
};
