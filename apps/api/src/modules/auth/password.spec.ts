import { describe, expect, it } from 'vitest';

import { hashPassword, verifyPassword } from './password.js';

describe('password', () => {
  it('memverifikasi hanya password yang benar', async () => {
    const stored = await hashPassword('rahasia-uji');

    expect(stored.startsWith('argon2id$')).toBe(true);
    expect(stored).not.toContain('rahasia-uji');
    await expect(verifyPassword('rahasia-uji', stored)).resolves.toBe(true);
    await expect(verifyPassword('rahasia-uj', stored)).resolves.toBe(false);
  });

  it('memberi salt berbeda untuk password yang sama', async () => {
    expect(await hashPassword('sama')).not.toBe(await hashPassword('sama'));
  });

  it('menolak format yang tidak dikenal', async () => {
    await expect(verifyPassword('x', 'plain-text')).resolves.toBe(false);
  });
});
