import { describe, expect, it } from 'vitest';

import {
  dashboardChecklistItemsQuerySchema,
  dashboardChecklistsQuerySchema,
  dashboardQuerySchema,
} from './dashboard.js';

describe('dashboard query schema', () => {
  it('accepts an area filter for chart drill-down', () => {
    expect(dashboardQuerySchema.parse({ area: 'Sewing' }).area).toBe('Sewing');
    expect(dashboardQuerySchema.safeParse({ area: 'x'.repeat(101) }).success).toBe(false);
  });

  it('accepts result filters for dashboard cross-filtering', () => {
    expect(dashboardQuerySchema.parse({ result: 'NOT_OK' }).result).toBe('NOT_OK');
    expect(dashboardQuerySchema.safeParse({ result: 'NA' }).success).toBe(false);
  });

  it('accepts result and defect filters for the collapsible checklist list', () => {
    expect(
      dashboardChecklistsQuerySchema.safeParse({ result: 'NOT_OK', defect: 'Stitching' }).success,
    ).toBe(true);
    expect(dashboardChecklistsQuerySchema.safeParse({ result: 'NA' }).success).toBe(false);
  });

  it('requires a checklist name and context for checklist occurrences', () => {
    expect(
      dashboardChecklistItemsQuerySchema.safeParse({
        area: 'Molding',
        process: 'Molding',
        title: 'Check Mold',
        result: 'NOT_OK',
      }).success,
    ).toBe(true);
    expect(dashboardChecklistItemsQuerySchema.safeParse({ area: 'Molding' }).success).toBe(false);
  });
});
