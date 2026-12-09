import { defineConfig, devices } from '@playwright/test';

/**
 * Tes end-to-end. Server web dan API harus sudah berjalan (pnpm dev).
 *   E2E_BASE_URL        alamat web   (default http://localhost:5173)
 *   E2E_API_URL         alamat API   (default http://localhost:3001/api/v1)
 *   E2E_ADMIN_PASSWORD  password akun admin; tanpa ini tes admin dilewati
 * Tes hanya menyentuh akun uji 999001 dan data berawalan "ZZ-E2E", lalu membersihkannya.
 */
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  // Semua tes memakai satu akun uji dan database yang sama, jadi berjalan berurutan.
  workers: 1,
  fullyParallel: false,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 390, height: 844 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
});
