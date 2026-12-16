import { NuxtIconBundle } from '@nuxt/icon/vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

import { openSourceLicenses } from './build/licenses.ts'
import pkg from './package.json' with { type: 'json' }
import { TASK_ICON_NAMES } from './src/core/taskIcons.ts'
import { ICONS } from './src/ui/icons.ts'

/*
 * The online demo (GitHub Pages) is the same app built with MAZONO_DEMO=1: it lives under
 * MAZONO_BASE (/mazono/), never looks for a server and opens on the example grove
 * (src/demo.ts). Normal builds have neither.
 */
const base = process.env.MAZONO_BASE ?? '/'
const demo = process.env.MAZONO_DEMO === '1'

export default defineConfig({
  base,
  define: { APP_VERSION: JSON.stringify(pkg.version), IS_DEMO: JSON.stringify(demo) },
  // `npm run dev` talks to a server started with `npm run server` (port 8787).
  server: { proxy: { '/api': 'http://localhost:8787' } },
  // `npm run preview` runs the app on its own, without a server.
  preview: { proxy: {} },
  plugins: [
    vue(),
    // Bundles every icon the app uses into the build, so they work offline and never come from
    // the internet. Our own (`mazono:`) icons are the SVG files in src/assets/icons.
    NuxtIconBundle({
      icons: [...Object.values(ICONS), ...Object.values(TASK_ICON_NAMES)],
      scan: false,
      customCollections: [{ prefix: 'mazono', dir: './src/assets/icons' }],
    }),
    // Settings → About: the open-source software shipped, with its licences (build/licenses.ts).
    openSourceLicenses({
      root: import.meta.dirname,
      alsoInApp: [
        '@iconify-json/lucide',
        'workbox-core',
        'workbox-precaching',
        'workbox-routing',
      ],
    }),
    VitePWA({
      registerType: 'autoUpdate',
      // Server calls must always reach the server, never the offline copy of the app, and so
      // must the licence texts, a plain file opened in a new tab (Settings → About).
      // push-sw.js shows phone notifications for the installation owner (Settings → Security).
      workbox: {
        navigateFallbackDenylist: [/^\/api\//, /\/third-party-licenses\.txt$/],
        // licenses.json too, so Settings → About lists the software offline as well.
        globPatterns: ['**/*.{js,wasm,css,html}', 'licenses.json'],
        importScripts: demo ? [] : ['push-sw.js'],
      },
      // The logo and icons are drawn by brand/build.py (see BRAND.md).
      includeAssets: [
        'icon.svg',
        'favicon.svg',
        'wordmark.svg',
        'wordmark-light.svg',
        'apple-touch-icon.png',
        'theme.js',
      ],
      manifest: {
        name: 'Mazono',
        short_name: 'Mazono',
        description: "Harvesting olives is hard work. Managing your grove shouldn't be.",
        theme_color: '#dce5c4',
        // The phone's start-up screen: the ripe olive of the icon, so it flows into the app's own.
        background_color: '#3b2436',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          {
            src: 'maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'monochrome-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'monochrome',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['./src/test-setup.ts'],
  },
})
