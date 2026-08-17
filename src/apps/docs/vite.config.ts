import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const repoRoot = resolve(__dirname, '../../..')

/**
 * The docs app is a static shell around the TypeDoc output in `public/api`,
 * which is generated and therefore never committed.
 */
export default defineConfig({
  base: './',
  build: {
    outDir: resolve(repoRoot, 'dist/builds/docs/0.1.0'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 2048,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        viewer: resolve(__dirname, 'viewer.html'),
      },
    },
  },
  // The architecture lives above this app, and the viewer inlines it at build
  // time, so the dev server has to be allowed to read it too.
  //
  // `open` because this is the documentation centre: `npm run dev` should put a
  // reader in front of the index rather than in front of a component gallery.
  server: { port: 5174, open: true, fs: { allow: [repoRoot] } },
})
