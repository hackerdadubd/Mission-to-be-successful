import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages: https://hackerdadubd.github.io/Mission-to-be-successful/
// base অবশ্যই repo-র নামের সাথে হুবহু মিলতে হবে (বড়/ছোট হাতের অক্ষরসহ)
const BASE = '/Mission-to-be-successful/'

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Hacker Dadu BD - Command Center',
        short_name: 'Hacker Dadu',
        description: 'Local-first personal tracker',
        theme_color: '#181D27',
        background_color: '#181D27',
        display: 'standalone',
        start_url: BASE,
        scope: BASE,
        icons: [
            {src: 'pwa-192x192.png',
             sizes: '192x192',
             type: 'image/png'
            },
       {src: 'pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png'
        }
          
          
        ],
      },
    }),
  ],
})