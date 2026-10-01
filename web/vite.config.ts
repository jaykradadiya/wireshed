import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/h': 'http://localhost:8080',
      '/v1': {
        target: 'http://localhost:8080',
        ws: true,
      },
      '/healthz': 'http://localhost:8080',
    },
  },
})
