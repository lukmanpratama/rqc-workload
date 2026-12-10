import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, '');
  const appName = env.VITE_APP_NAME || 'RQC Checklist';
  // WEB_PORT hanya dibaca di sini; tanpa prefix VITE_ ia tidak masuk bundle.
  const port = Number(env.WEB_PORT || 5173);

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['favicon.ico', 'icons/apple-touch-icon.png'],
        manifest: {
          name: appName,
          short_name: 'RQC Checklist',
          description: 'Checklist workload harian RQC',
          lang: 'id',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#f4f6fb',
          theme_color: '#0b2a5b',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        // Hanya app shell yang di-cache. Request API tidak pernah disimpan:
        // mode offline belum disetujui.
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    // strictPort: lebih baik gagal jelas daripada pindah port dan ditolak CORS.
    server: { port, strictPort: true },
    preview: { port, strictPort: true },
  };
});
