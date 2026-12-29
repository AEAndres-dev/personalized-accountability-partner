import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Personalized Accountability Partner',
        short_name: 'Accountability',
        description:
          'Local-first daily accountability dashboard: live clock, time-in/out alarms, Pomodoro, weather, AI companion, top-3 tasks, and streaks.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#0f1115',
        theme_color: '#171a21',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        // robots.txt is part of the static-hosting baseline ($0 host, personal app,
        // no indexing). The manifest itself and the manifest icon entries
        // (icon-192/icon-512) are auto-added by vite-plugin-pwa, so the globs
        // deliberately avoid *.png/*.webmanifest at the root to keep the precache
        // manifest at exactly 11 unique entries with no duplicate rows:
        // index/offline html, registerSW, assets js+css, favicon.ico,
        // apple-touch-icon, robots.txt, manifest.webmanifest, icon-192, icon-512.
        globPatterns: ['**/*.{js,css,html,ico}', 'icons/apple-touch-icon.png', 'robots.txt'],
        navigateFallback: 'offline.html',
      },
    }),
  ],
});
