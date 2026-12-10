import { describe, expect, it } from 'vitest';

import { userCreateSchema, userUpdateSchema } from './admin.js';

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
