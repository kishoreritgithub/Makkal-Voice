import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api is the server (server/proxy.mjs): it serves the built app in Docker and, optionally, Sarvam / Claude
// behind server-side keys. In dev it may not be running; then answer "no keys" instead of a noisy 500.
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500 }, // the Astryx component library is one ~1.2 MB (400 KB gzip) chunk
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        configure: (proxy) => {
          proxy.on('error', (_err, req, res) => {
            if (res.headersSent || !res.writeHead) return
            const health = req.url && req.url.startsWith('/api/health')
            res.writeHead(health ? 200 : 503, { 'content-type': 'application/json' })
            res.end(JSON.stringify(health ? { sarvam: false, claude: false } : { error: 'api server not running' }))
          })
        },
      },
    },
  },
})
