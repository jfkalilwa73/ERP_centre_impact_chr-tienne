import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

const projectRoot = import.meta.dirname

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'logo-icc.png'],
      manifest: {
        name: 'Impact Centre Chrétien — ERP',
        short_name: 'ICC ERP',
        description: 'ERP du Centre Chrétien d’Impact',
        lang: 'fr',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#130025',
        theme_color: '#130025',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Pas de navigateFallback : le precache ne contient pas index.html
        // (le glob workbox ne voit pas dist/assets au moment de la generation),
        // ce qui faisait echouer le service worker entier. nginx gere deja
        // le fallback SPA via try_files. undefined ecrase le defaut du plugin.
        navigateFallback: undefined,
        runtimeCaching: [
          {
            urlPattern: /\/assets\/.*\.(?:js|css|mjs|wasm)$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'erp-assets' },
          },
          {
            urlPattern: /\/(?:pwa|logo|embleme|favicon|icons)[^/]*\.(?:png|svg|webmanifest)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'erp-static', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(projectRoot, './src'),
    },
  },
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  server: {
    port: 3000,
    host: true,
    allowedHosts: ['localhost', '127.0.0.1', 'icc-erp-icc-erp-akypi4-54d8f5-185-164-111-168.sslip.io'],
    headers: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; connect-src 'self' http://localhost:8000 ws://localhost:3000 https://api.maptiler.com https://tiles.mapterhorn.com https://nominatim.openstreetmap.org; img-src 'self' data: blob: https: http://localhost:8000; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'",
    },
    watch: {
      usePolling: true,
      awaitWriteFinish: {
        stabilityThreshold: 300,
        pollInterval: 100,
      },
    },
    // Dans Compose, BACKEND_PROXY_TARGET vaut http://backend:80.
    proxy: {
      '/api': {
        target: process.env.BACKEND_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
        secure: false,
      },
      '/sanctum': {
        target: process.env.BACKEND_PROXY_TARGET || 'http://localhost:8000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    // Les parcours complets enchaînent plusieurs appels simulés, chacun temporisé.
    testTimeout: 20_000,
  },
})