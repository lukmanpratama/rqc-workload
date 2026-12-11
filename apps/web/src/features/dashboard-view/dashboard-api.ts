import { useQuery } from '@tanstack/react-query';
import type {
  DashboardChecklistRowDto,
  DashboardFindingDto,
  DashboardOverviewDto,
} from '@rqc/shared';

import { apiRequest } from '@/lib/api-client';

export interface DashboardFilters {
  from: string;
  to: string;
  factory: string;
  area: string;
  /** Nomor Cell, kosong = semua. */
  cell: string;
  /** NIK RQC, kosong = semua. */
  rqc: string;
}

export interface PointRef {
  result: 'OK' | 'NOT_OK';
  area: string;
  process: string;
  title: string;
}

function search(params: Record<string, string>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.toString();
}

export function useOverview(filters: DashboardFilters) {
  return useQuery({
    queryKey: ['dashboard', 'overview', filters],
    queryFn: async ({ signal }) =>
      (
        await apiRequest<DashboardOverviewDto>(`/dashboard/overview?${search({ ...filters })}`, {
          signal,
        })
      ).data,
    placeholderData: (previous) => previous,
  });
}

export function useRows(filters: DashboardFilters, point: PointRef | null) {
  return useQuery({
    queryKey: ['dashboard', 'rows', filters, point],
    enabled: point !== null,
    queryFn: async ({ signal }) =>
      (
        await apiRequest<DashboardChecklistRowDto[]>(
          `/dashboard/rows?${search({ ...filters, ...point! })}`,
          { signal },
        )
      ).data,
  });
}

export function useFinding(itemId: string | null) {
  return useQuery({
    queryKey: ['dashboard', 'finding', itemId],
    enabled: itemId !== null,
    queryFn: async ({ signal }) =>
      (
        await apiRequest<DashboardFindingDto>(`/dashboard/items/${itemId}`, {
          signal,
        })
      ).data,
  });
}
