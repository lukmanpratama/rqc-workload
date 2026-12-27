import { describe, expect, it } from 'vitest';

import { toCounts } from './dashboard.service.js';

describe('toCounts', () => {
  it('returns 0% when total is 0', () => {
    expect(toCounts(0, 0)).toEqual({ ok: 0, notOk: 0, total: 0, okPct: 0, notOkPct: 0 });
  });

  it('rounds percentages to 2 decimal places and keeps okPct + notOkPct = 100', () => {
    expect(toCounts(1, 2)).toEqual({ ok: 1, notOk: 2, total: 3, okPct: 33.33, notOkPct: 66.67 });
    expect(toCounts(2, 1)).toEqual({ ok: 2, notOk: 1, total: 3, okPct: 66.67, notOkPct: 33.33 });
    expect(toCounts(14, 157)).toEqual({ ok: 14, notOk: 157, total: 171, okPct: 8.19, notOkPct: 91.81 });
  });
});
