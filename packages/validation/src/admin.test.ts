import { describe, expect, it } from 'vitest';

import {
  adminChecklistQuerySchema,
  adminListQuerySchema,
  mdCalibrationSlotSchema,
  userCreateSchema,
  userUpdateSchema,
} from './admin.js';

const user = {
  nik: '12345',
  name: 'RQC Test',
  role: 'RQC',
  isActive: true,
};

describe('user master schemas', () => {
  it('requires an initial password with at least eight characters', () => {
    expect(userCreateSchema.safeParse({ ...user, password: 'short' }).success).toBe(false);
    expect(userCreateSchema.safeParse({ ...user, password: 'password8' }).success).toBe(true);
  });

  it('allows updates without changing the existing password', () => {
    expect(userUpdateSchema.safeParse(user).success).toBe(true);
    expect(userUpdateSchema.safeParse({ ...user, password: 'short' }).success).toBe(false);
  });
});

describe('admin checklist query schema', () => {
  it('defaults sorting to newest first and accepts supported sort columns', () => {
    expect(adminChecklistQuerySchema.parse({}).sortBy).toBe('date');
    expect(adminChecklistQuerySchema.parse({}).sortOrder).toBe('desc');
    expect(adminChecklistQuerySchema.safeParse({ sortBy: 'notOk', sortOrder: 'asc' }).success).toBe(
      true,
    );
    expect(adminChecklistQuerySchema.safeParse({ filterCell: 'Cell 02' }).success).toBe(true);
    expect(
      adminChecklistQuerySchema.parse({ filterCell: '["Cell 02","Cell 01"]' }).filterCell,
    ).toEqual(['Cell 02', 'Cell 01']);
    expect(adminChecklistQuerySchema.safeParse({ sortBy: 'password' }).success).toBe(false);
  });
});

describe('master list query schema', () => {
  it('accepts supported sorting and rejects unknown columns', () => {
    expect(adminListQuerySchema.parse({}).sortBy).toBe('');
    expect(adminListQuerySchema.safeParse({ sortBy: 'name', sortOrder: 'desc' }).success).toBe(true);
    expect(adminListQuerySchema.safeParse({ sortBy: 'password' }).success).toBe(false);
  });
});

describe('MD calibration slot schema', () => {
  const passing = {
    acrylic: 'PASS',
    ferrous: 'PASS',
    ferrousAcrylic: 'PASS',
    nonFerrous: 'PASS',
    conditionalMachine: 'OK',
  };

  it('requires remarks only when Conditional Machine is NOT OK', () => {
    expect(mdCalibrationSlotSchema.safeParse(passing).success).toBe(true);
    expect(
      mdCalibrationSlotSchema.safeParse({ ...passing, acrylic: 'FAIL' }).success,
    ).toBe(true);
    expect(
      mdCalibrationSlotSchema.safeParse({ ...passing, conditionalMachine: 'NOT_OK' }).success,
    ).toBe(false);
    expect(
      mdCalibrationSlotSchema.safeParse({
        ...passing,
        conditionalMachine: 'NOT_OK',
        remarks: 'Metal detector tidak berfungsi',
      }).success,
    ).toBe(true);
  });
});
