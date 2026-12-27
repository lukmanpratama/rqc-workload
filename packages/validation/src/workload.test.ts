import { describe, expect, it } from 'vitest';

import { updateCellSchema, updateItemSchema } from './workload.js';

describe('updateCellSchema', () => {
  it('accepts multiple models per area or cell and clearing them', () => {
    expect(
      updateCellSchema.safeParse({ area: 'Proses Cutting', models: ['Model A', 'Model B'] })
        .success,
    ).toBe(true);
    expect(updateCellSchema.safeParse({ models: ['Model A', 'Model B'] }).success).toBe(true);
    expect(updateCellSchema.safeParse({ models: [] }).success).toBe(true);
    expect(updateCellSchema.safeParse({ models: ['  '] }).success).toBe(false);
  });

  it('accepts a master Model or clearing the selection', () => {
    expect(updateCellSchema.safeParse({ model: 'Model A' }).success).toBe(true);
    expect(updateCellSchema.safeParse({ model: null }).success).toBe(true);
  });

  it('continues accepting legacy PO master selections', () => {
    expect(updateCellSchema.safeParse({ poMasterId: 12 }).success).toBe(true);
    expect(updateCellSchema.safeParse({ model: '  ' }).success).toBe(false);
  });
});

describe('updateItemSchema', () => {
  it('accepts supervisor updates', () => {
    expect(updateItemSchema.safeParse({ supervisor: 'Budi' }).success).toBe(true);
    expect(updateItemSchema.safeParse({}).success).toBe(false);
  });
});
