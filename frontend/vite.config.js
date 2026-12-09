import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Proxy usado apenas no "npm run dev" local (fora de container)
// quem encaminha /api e /cozinha é o NGINX (nginx.conf.template)
const backendTarget = process.env.VITE_PROXY_TARGET || 'http://localhost:3000'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: backendTarget,
        changeOrigin: true,
      },
      '/cozinha': {
        target: backendTarget,
        changeOrigin: true,
      },
    },
  },
})