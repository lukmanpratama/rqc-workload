import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // SWC dipakai agar metadata decorator NestJS ikut dihasilkan saat test.
  plugins: [swc.vite()],
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
    // Nilai khusus test. Tidak pernah dipakai oleh aplikasi yang berjalan.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/test',
      WEB_ORIGIN: 'http://localhost:5173',
      SESSION_SECRET: 'test-only-session-secret-not-for-any-environment',
      LOG_LEVEL: 'error',
    },
  },
});
