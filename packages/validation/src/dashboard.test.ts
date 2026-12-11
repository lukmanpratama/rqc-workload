import { describe, expect, it } from 'vitest';

import { dashboardQuerySchema } from './dashboard.js';

describe('dashboard query schema', () => {
  it('accepts an area filter for chart drill-down', () => {
    expect(dashboardQuerySchema.parse({ area: 'Sewing' }).area).toBe('Sewing');
    expect(dashboardQuerySchema.safeParse({ area: 'x'.repeat(101) }).success).toBe(false);
  });
});
