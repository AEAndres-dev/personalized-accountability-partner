import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        name: 'Personalized Accountability Partner',
        short_name: 'Accountability',
        theme_color: '#0f1115',
        background_color: '#0f1115',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          { src: '/icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: '/icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        navigateFallback: 'offline.html',
        runtimeCaching: [
          { urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/, handler: 'StaleWhileRevalidate', options: { cacheName: 'weather-api', expiration: { maxEntries: 50, maxAgeSeconds: 600 } } },
          { urlPattern: /^https:\/\/geocoding-api\.open-meteo\.com\/.*/, handler: 'StaleWhileRevalidate', options: { cacheName: 'geocoding-api', expiration: { maxEntries: 20, maxAgeSeconds: 3600 } } }
        ]
      }
    })
  ]
})
