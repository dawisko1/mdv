import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const repoRoot = resolve(__dirname, '../../..')

/**
 * The docs app is a static shell around the TypeDoc output in `public/api`,
 * which is generated and therefore never committed.
 */
export default defineConfig({
  build: { outDir: resolve(repoRoot, 'dist/builds/docs/0.1.0'), emptyOutDir: true },
  server: { port: 5174 },
})
