import { defineConfig } from 'vite'

/**
 * Build of the API reference page.
 *
 * The page imports the generated OpenAPI document directly, so the bundle is
 * self-contained: opening the built output needs no server able to serve
 * `generated/swagger.json` alongside it.
 */
export default defineConfig({
  base: './',
  build: {
    outDir: '../../../dist/builds/api-docs/0.1.0',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2048,
  },
})
