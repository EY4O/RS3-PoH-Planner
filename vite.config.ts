import { createReadStream, existsSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Dev server only: serve the `local-models/` folder (game models for the 3D view on this PC,
 * made by scripts/convert-meshes.py). The folder is not in the repository and a build does
 * not copy it, so the web site never has these files.
 */
function localModels(): Plugin {
  const root = resolve(import.meta.dirname, 'local-models')
  return {
    name: 'local-models',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/local-models', (req, res) => {
        const file = join(root, decodeURIComponent((req.url ?? '').split('?')[0]))
        if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/octet-stream')
        res.setHeader('Cache-Control', 'no-cache')
        createReadStream(file).pipe(res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localModels()],
  build: { chunkSizeWarningLimit: 800 },
})
