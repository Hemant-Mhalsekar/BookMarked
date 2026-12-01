import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Serves the English data for reading book covers (Tesseract) from our own site at
 * /tessdata/eng.traineddata.gz, a fixed name the OCR worker can find. Copied from the
 * @tesseract.js-data/eng package, so the 3 MB file isn't kept in git.
 */
function tessdata() {
  const file = createRequire(import.meta.url).resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')
  const url = '/tessdata/eng.traineddata.gz'
  return {
    name: 'bookmarked-tessdata',
    configureServer(server) {
      server.middlewares.use(url, (_req, res) => {
        res.setHeader('Content-Type', 'application/octet-stream')
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: url.slice(1), source: readFileSync(file) })
    },
  }
}

// In development the API is proxied through Vite, so the browser sees one origin
// (localhost:5173) and the httpOnly refresh cookie works without CORS tricks.
export default defineConfig({
  plugins: [react(), tessdata()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET ?? 'http://localhost:8080',
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    env: { VITE_API_URL: 'http://localhost/api' },
  },
})
