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

const FACET_PARAM_KEYS = new Set([
  'from',
  'to',
  'factory',
  'status',
  'q',
  'filterDate',
  'filterFactory',
  'filterCell',
  'filterNik',
  'filterRqc',
  'filterPo',
  'filterOk',
  'filterNotOk',
  'filterNa',
  'filterPending',
  'filterStatus',
]);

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

export function useAdminChecklistFacets(field: string | null, params: Params) {
  const facetParams = Object.fromEntries(
    Object.entries(params).filter(([key]) => FACET_PARAM_KEYS.has(key)),
  );

  return useQuery({
    queryKey: ['admin', 'cells', 'facets', field, facetParams] as QueryKey,
    enabled: field !== null,
    staleTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) =>
      (
        await apiRequest<{ value: string; count: number }[]>(
          `/admin/cells/facets?${queryString({ ...facetParams, field: field ?? '' })}`,
          { signal },
        )
      ).data,
  });
}

export function useAdminAll<T>(path: string, paged = true, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['admin', path, 'all'] as QueryKey,
    queryFn: async ({ signal }): Promise<T[]> => {
      if (!paged) {
        return (await apiRequest<T[]>(`/admin/${path}`, { signal })).data;
      }

      const limit = 100;
      const firstPage = await apiRequest<T[]>(
        `/admin/${path}?${queryString({ page: 1, limit })}`,
        { signal },
      );
      const rows = [...firstPage.data];
      const totalPages = firstPage.meta?.totalPages ?? 1;
      const batchSize = 8;
      for (let firstPageNumber = 2; firstPageNumber <= totalPages; firstPageNumber += batchSize) {
        const pageNumbers = Array.from(
          { length: Math.min(batchSize, totalPages - firstPageNumber + 1) },
          (_, index) => firstPageNumber + index,
        );
        const responses = await Promise.all(
          pageNumbers.map((page) =>
            apiRequest<T[]>(`/admin/${path}?${queryString({ page, limit })}`, { signal }),
          ),
        );
        for (const response of responses) rows.push(...response.data);
      }
      return rows;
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
