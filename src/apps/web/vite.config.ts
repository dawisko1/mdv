import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { browserEnvironmentDefine } from '../../config/src/browser-environment'

const repoRoot = resolve(__dirname, '../../..')

/**
 * The browser host resolves the workspace packages from source, exactly as the
 * desktop host does, so both compile the same code.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@mdv/ui/styles.css': resolve(repoRoot, 'src/packages/ui/src/styles/tokens.css'),
      '@mdv/common': resolve(repoRoot, 'src/packages/common/src/index.ts'),
      '@mdv/ioc': resolve(repoRoot, 'src/packages/ioc/src/index.ts'),
      '@mdv/ui': resolve(repoRoot, 'src/packages/ui/src/index.ts'),
      '@mdv/sdk': resolve(repoRoot, 'src/packages/sdk/src/index.ts'),
      '@mdv/fakes': resolve(repoRoot, 'src/packages/fakes/src/index.ts'),
      '@mdv/observability/abstractions': resolve(
        repoRoot,
        'src/packages/observability/src/abstractions.ts',
      ),
      '@mdv/observability': resolve(repoRoot, 'src/packages/observability/src/index.ts'),
      '@mdv/notifications/abstractions': resolve(
        repoRoot,
        'src/packages/notifications/src/abstractions.ts',
      ),
      '@mdv/events/abstractions': resolve(repoRoot, 'src/packages/events/src/abstractions.ts'),
      '@mdv/theme/abstractions': resolve(repoRoot, 'src/packages/theme/src/abstractions.ts'),
      '@mdv/theme': resolve(repoRoot, 'src/packages/theme/src/index.ts'),
      '@mdv/events': resolve(repoRoot, 'src/packages/events/src/index.ts'),
      '@mdv/notifications': resolve(repoRoot, 'src/packages/notifications/src/index.ts'),
      '@mdv/tasks/abstractions': resolve(repoRoot, 'src/packages/tasks/src/abstractions.ts'),
      '@mdv/tasks': resolve(repoRoot, 'src/packages/tasks/src/index.ts'),
      '@mdv/storage-drivers': resolve(repoRoot, 'src/packages/storage-drivers/src/index.ts'),
      '@mdv/storage/abstractions': resolve(repoRoot, 'src/domains/storage/src/abstractions.ts'),
      '@mdv/storage': resolve(repoRoot, 'src/domains/storage/src/index.ts'),
      '@mdv/workbench': resolve(repoRoot, 'src/packages/workbench/src/index.ts'),
      // The subpath alias is listed first: Vite matches in declaration order,
      // and the bare name would otherwise swallow `/abstractions`.
      '@mdv/editor/abstractions': resolve(repoRoot, 'src/domains/editor/src/abstractions.ts'),
      '@mdv/editor': resolve(repoRoot, 'src/domains/editor/src/index.ts'),
      '@mdv/indexer/abstractions': resolve(repoRoot, 'src/domains/indexer/src/abstractions.ts'),
      '@mdv/indexer': resolve(repoRoot, 'src/domains/indexer/src/index.ts'),
      '@mdv/link-viewer/abstractions': resolve(
        repoRoot,
        'src/domains/link-viewer/src/abstractions.ts',
      ),
      '@mdv/link-viewer': resolve(repoRoot, 'src/domains/link-viewer/src/index.ts'),
      '@mdv/workspace/abstractions': resolve(
        repoRoot,
        'src/domains/workspace/src/abstractions.ts',
      ),
      '@mdv/workspace': resolve(repoRoot, 'src/domains/workspace/src/index.ts'),
      '@mdv/app-config': resolve(repoRoot, 'src/config/src/index.ts'),
    },
  },
  css: { modules: { localsConvention: 'camelCaseOnly' } },
  // The `.env` lives at the repository root, not in this app, so Vite has to be
  // told where to look for `VITE_*` names.
  envDir: repoRoot,
  // Everything else the config layer reads is injected: a browser has no
  // `process.env`, so without this every setting fell back to its default in
  // silence (ADR 035).
  define: browserEnvironmentDefine(repoRoot),
  build: { outDir: resolve(repoRoot, 'dist/builds/web/0.1.0'), emptyOutDir: true },
  server: { port: 5173 },
})
