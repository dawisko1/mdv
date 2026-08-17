import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { browserEnvironmentDefine } from '../../config/src/browser-environment'

const repoRoot = resolve(__dirname, '../../..')

/**
 * Workspace packages are consumed as TypeScript source, so they are aliased
 * rather than resolved through `node_modules`; only native and Electron
 * modules stay external.
 */
const alias = {
  '@xmled/ui/styles.css': resolve(repoRoot, 'src/packages/ui/src/styles/tokens.css'),
  '@xmled/common': resolve(repoRoot, 'src/packages/common/src/index.ts'),
  '@xmled/observability/abstractions': resolve(
    repoRoot,
    'src/packages/observability/src/abstractions.ts',
  ),
  '@xmled/observability': resolve(repoRoot, 'src/packages/observability/src/index.ts'),
  '@xmled/notifications/abstractions': resolve(
    repoRoot,
    'src/packages/notifications/src/abstractions.ts',
  ),
  '@xmled/events/abstractions': resolve(repoRoot, 'src/packages/events/src/abstractions.ts'),
  '@xmled/theme/abstractions': resolve(repoRoot, 'src/packages/theme/src/abstractions.ts'),
  '@xmled/theme': resolve(repoRoot, 'src/packages/theme/src/index.ts'),
  '@xmled/events': resolve(repoRoot, 'src/packages/events/src/index.ts'),
  '@xmled/notifications': resolve(repoRoot, 'src/packages/notifications/src/index.ts'),
  '@xmled/tasks/abstractions': resolve(repoRoot, 'src/packages/tasks/src/abstractions.ts'),
  '@xmled/tasks': resolve(repoRoot, 'src/packages/tasks/src/index.ts'),
  '@xmled/storage-drivers/node': resolve(repoRoot, 'src/packages/storage-drivers/src/node.ts'),
  '@xmled/storage-drivers': resolve(repoRoot, 'src/packages/storage-drivers/src/index.ts'),
  '@xmled/storage/abstractions': resolve(repoRoot, 'src/domains/storage/src/abstractions.ts'),
  '@xmled/storage': resolve(repoRoot, 'src/domains/storage/src/index.ts'),
  '@xmled/fakes': resolve(repoRoot, 'src/packages/fakes/src/index.ts'),
  '@xmled/ioc': resolve(repoRoot, 'src/packages/ioc/src/index.ts'),
  '@xmled/ui': resolve(repoRoot, 'src/packages/ui/src/index.ts'),
  '@xmled/workbench': resolve(repoRoot, 'src/packages/workbench/src/index.ts'),
  // The subpath alias is listed first: Vite matches in declaration order, and
  // the bare name would otherwise swallow `/abstractions`.
  '@xmled/editor/abstractions': resolve(repoRoot, 'src/domains/editor/src/abstractions.ts'),
  '@xmled/editor': resolve(repoRoot, 'src/domains/editor/src/index.ts'),
  '@xmled/indexer/abstractions': resolve(repoRoot, 'src/domains/indexer/src/abstractions.ts'),
  '@xmled/indexer': resolve(repoRoot, 'src/domains/indexer/src/index.ts'),
  '@xmled/link-viewer/abstractions': resolve(
    repoRoot,
    'src/domains/link-viewer/src/abstractions.ts',
  ),
  '@xmled/link-viewer': resolve(repoRoot, 'src/domains/link-viewer/src/index.ts'),
  '@xmled/workspace/abstractions': resolve(repoRoot, 'src/domains/workspace/src/abstractions.ts'),
  '@xmled/workspace': resolve(repoRoot, 'src/domains/workspace/src/index.ts'),
  '@xmled/database': resolve(repoRoot, 'src/database/src/index.ts'),
  '@xmled/app-config/environment': resolve(repoRoot, 'src/config/src/environment-file.ts'),
  '@xmled/app-config': resolve(repoRoot, 'src/config/src/index.ts'),
}

export default defineConfig({
  main: {
    resolve: { alias },
    build: {
      rollupOptions: { external: ['electron', 'better-sqlite3'] },
    },
  },
  preload: {
    resolve: { alias },
    build: {
      rollupOptions: { external: ['electron'] },
    },
  },
  renderer: {
    root: __dirname,
    resolve: { alias },
    plugins: [react()],
    envDir: repoRoot,
    // The renderer is a browser context with no `process.env`, so the settings
    // the config layer reads are injected at build time (ADR 035).
    define: browserEnvironmentDefine(repoRoot),
    css: {
      modules: { localsConvention: 'camelCaseOnly' },
    },
    build: {
      rollupOptions: { input: resolve(__dirname, 'index.html') },
    },
  },
})
