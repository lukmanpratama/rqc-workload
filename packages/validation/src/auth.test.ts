import { describe, expect, it } from 'vitest';

import { changePasswordSchema } from './auth.js';

const issueOf = (input: unknown) => {
  const result = changePasswordSchema.safeParse(input);
  return result.success ? null : result.error.issues[0];
};

describe('changePasswordSchema', () => {
  it('menerima password baru yang valid', () => {
    expect(issueOf({ currentPassword: 'lama-123', newPassword: 'baru-4567' })).toBeNull();
  });

  it('menolak password baru yang terlalu pendek', () => {
    expect(issueOf({ currentPassword: 'lama-123', newPassword: 'pendek' })).toMatchObject({
      path: ['newPassword'],
    });
  });

  it('menolak password baru yang sama dengan password lama', () => {
    expect(issueOf({ currentPassword: 'sama-sama-1', newPassword: 'sama-sama-1' })).toMatchObject({
      path: ['newPassword'],
      message: 'Password baru harus berbeda dari password saat ini',
    });
  });

  it('menolak spasi di awal atau akhir', () => {
    expect(issueOf({ currentPassword: 'lama-123', newPassword: ' baru-4567' })).toMatchObject({
      path: ['newPassword'],
    });
  });
});
