import { useQuery } from '@tanstack/react-query';
import type { DashboardOverviewDto } from '@rqc/shared';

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
