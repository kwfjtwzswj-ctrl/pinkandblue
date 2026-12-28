import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'PINK&BLUE',
        short_name: 'PINK&BLUE',
        description: 'Shared lists, with pink jobs and blue jobs.',
        start_url: '/',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        // Android: long-press the app icon for "Say a job", or drag it out onto the Home Screen as its own button.
        shortcuts: [{ name: 'Say a job', short_name: 'Say a job', description: 'Add a job by voice', url: '/#/say', icons: [{ src: 'icon-192.png', sizes: '192x192' }] }],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { navigateFallback: '/index.html', globPatterns: ['**/*.{js,css,html,svg,png}'] },
    }),
  ],
})
