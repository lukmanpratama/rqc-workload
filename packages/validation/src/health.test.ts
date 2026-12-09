import { describe, expect, it } from 'vitest';

import { healthStatusSchema } from './health.js';

describe('healthStatusSchema', () => {
  it('menerima status sehat', () => {
    const value = { status: 'ok', database: 'up', timestamp: '2026-12-08T03:00:00.000Z' };

    expect(healthStatusSchema.parse(value)).toEqual(value);
  });

  it('menolak database yang tidak up', () => {
    const value = { status: 'ok', database: 'down', timestamp: '2026-12-08T03:00:00.000Z' };

    expect(healthStatusSchema.safeParse(value).success).toBe(false);
  });
});
