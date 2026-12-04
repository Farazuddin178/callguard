import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

export default defineConfig({
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  worker: { format: 'es' },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        name: 'CallGuard',
        short_name: 'CallGuard',
        description: 'Private scam-call warnings in English and Hindi.',
        lang: 'en',
        start_url: '/',
        display: 'standalone',
        theme_color: '#fffdf7',
        background_color: '#fffdf7',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['index.html', 'registerSW.js', 'assets/{index,clip-whisper,how-to-guide,scam-game}-*.js', 'assets/*.{css,woff2}', 'assets/hero-ribbon-*.webp', 'media/callguard-demo-poster.webp'],
        globIgnores: ['assets/{whisper.worker,semantic.worker,capture.worklet}-*.js', 'scam-model/**', 'media/*.{webm,mp4}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [{
          urlPattern: ({ sameOrigin, url }) => sameOrigin &&
            /^\/assets\/(?:(?:whisper\.worker|semantic\.worker|capture\.worklet)-[\w-]+\.js|ort-wasm-simd-threaded\.jsep-[\w-]+\.(?:wasm|mjs))$/.test(url.pathname),
          handler: 'CacheFirst',
          options: {
            cacheName: 'callguard-speech-runtime',
            cacheableResponse: { statuses: [200] },
          },
        }],
      },
    }),
  ],
})
