import { describe, expect, it } from 'vitest';

import { updateCellSchema } from './workload.js';

describe('updateCellSchema', () => {
  it('accepts a master Model or clearing the selection', () => {
    expect(updateCellSchema.safeParse({ model: 'Model A' }).success).toBe(true);
    expect(updateCellSchema.safeParse({ model: null }).success).toBe(true);
  });

  it('continues accepting legacy PO master selections', () => {
    expect(updateCellSchema.safeParse({ poMasterId: 12 }).success).toBe(true);
    expect(updateCellSchema.safeParse({ model: '  ' }).success).toBe(false);
  });
});
