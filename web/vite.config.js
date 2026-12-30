import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/')
          if (!norm.includes('/node_modules/')) return undefined
          if (
            norm.includes('/node_modules/react/') ||
            norm.includes('/node_modules/react-dom/') ||
            norm.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react'
          }
          if (norm.includes('/node_modules/@supabase/')) {
            return 'vendor-supabase'
          }
          if (norm.includes('/node_modules/lucide-react/')) {
            return 'vendor-icons'
          }
          return undefined
        },
      },
    },
  },
})
