import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/fieldvoice/',
  plugins: [react(), tailwindcss(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['fieldvoice.svg'],
    manifest: {
      name: 'FieldVoice — Field service copilot',
      short_name: 'FieldVoice',
      description: 'Private, on-device assistance for field service work.',
      theme_color: '#f5f6f2',
      background_color: '#f5f6f2',
      display: 'standalone',
      start_url: '/fieldvoice/',
      scope: '/fieldvoice/',
      icons: [{ src: '/fieldvoice/fieldvoice.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
    },
    workbox: { navigateFallback: '/fieldvoice/index.html', globPatterns: ['**/*.{html,js,css,svg,ico,png,woff2}'] },
  })],
})
