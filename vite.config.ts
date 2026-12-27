import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json'

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || pkg.version) },
  build: { target: 'safari13.1', cssTarget: 'safari13.1' },
  plugins: [
    react(),
    VitePWA({
      injectRegister: false,
      manifest: {
        // The default ID is the resolved start URL, including its repository path.
        name: 'Serenitea',
        short_name: 'Serenitea',
        description: 'A calendar and to-do list for your household.',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#f7f5ef',
        background_color: '#f7f5ef',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,png,webmanifest,woff,woff2}'],
        navigateFallback: 'index.html',
        inlineWorkboxRuntime: true,
        clientsClaim: true,
        skipWaiting: false,
        cleanupOutdatedCaches: false,
      },
    }),
  ],
})
