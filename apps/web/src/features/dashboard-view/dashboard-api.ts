import type { DashboardSection } from '@rqc/validation';
import { useQuery } from '@tanstack/react-query';
import type {
  DashboardChecklistOccurrenceDto,
  DashboardChecklistSummaryDto,
  DashboardOverviewDto,
} from '@rqc/shared';

import { apiRequest } from '@/lib/api-client';

export interface DashboardFilters {
  section: DashboardSection;
  from: string;
  to: string;
  factory: string;
  area: string;
  /** Nomor Cell, kosong = semua. */
  cell: string;
  /** NIK RQC, kosong = semua. */
  rqc: string;
  /** Nama Model, kosong = semua. */
  model: string;
  /** Hasil checklist, kosong = OK dan NOT OK. */
  result: '' | 'OK' | 'NOT_OK';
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

export function useDashboardChecklists(
  filters: DashboardFilters,
  result: 'OK' | 'NOT_OK' | undefined,
  defect: string | undefined,
) {
  return useQuery({
    queryKey: ['dashboard', 'checklists', filters, result, defect],
    queryFn: async ({ signal }) =>
      (
        await apiRequest<DashboardChecklistSummaryDto[]>(
          `/dashboard/checklists?${search({
            ...filters,
            result: result ?? filters.result,
            defect: defect ?? '',
          })}`,
          { signal },
        )
      ).data,
  });
}

export function useDashboardChecklistItems(
  filters: DashboardFilters,
  group: Pick<DashboardChecklistSummaryDto, 'area' | 'process' | 'title'>,
  result: 'OK' | 'NOT_OK' | undefined,
  defect: string | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['dashboard', 'checklist-items', filters, group, result, defect],
    enabled,
    queryFn: async ({ signal }) =>
      (
        await apiRequest<DashboardChecklistOccurrenceDto[]>(
          `/dashboard/checklist-items?${search({
            ...filters,
            ...group,
            result: result ?? filters.result,
            defect: defect ?? '',
          })}`,
          { signal },
        )
      ).data,
  });
}
