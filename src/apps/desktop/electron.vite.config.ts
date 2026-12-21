import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import { browserEnvironmentDefine } from '../../config/src/browser-environment'
import { PRODUCTION_POLICY } from './src/main/security'

/**
 * Writes the production Content-Security-Policy into the built index.html.
 *
 * The packaged app loads its page from a file, which never passes through the
 * main process's header hook, so the policy has to travel inside the page.
 * Only for builds: the dev server needs Vite's inline scripts, and gets its
 * policy as a header instead.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'mdv-content-security-policy',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${PRODUCTION_POLICY}" />`,
      ),
  }
}

const repoRoot = resolve(__dirname, '../../..')

/**
 * Workspace packages are consumed as TypeScript source, so they are aliased
 * rather than resolved through `node_modules`; only native and Electron
 * modules stay external.
 */
const alias = {
  '@mdv/ui/styles.css': resolve(repoRoot, 'src/packages/ui/src/styles/tokens.css'),
  '@mdv/common': resolve(repoRoot, 'src/packages/common/src/index.ts'),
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
  '@mdv/storage-drivers/node': resolve(repoRoot, 'src/packages/storage-drivers/src/node.ts'),
  '@mdv/storage-drivers': resolve(repoRoot, 'src/packages/storage-drivers/src/index.ts'),
  '@mdv/storage/abstractions': resolve(repoRoot, 'src/domains/storage/src/abstractions.ts'),
  '@mdv/storage': resolve(repoRoot, 'src/domains/storage/src/index.ts'),
  '@mdv/fakes': resolve(repoRoot, 'src/packages/fakes/src/index.ts'),
  '@mdv/ioc': resolve(repoRoot, 'src/packages/ioc/src/index.ts'),
  '@mdv/ui': resolve(repoRoot, 'src/packages/ui/src/index.ts'),
  '@mdv/workbench': resolve(repoRoot, 'src/packages/workbench/src/index.ts'),
  // The subpath alias is listed first: Vite matches in declaration order, and
  // the bare name would otherwise swallow `/abstractions`.
  '@mdv/editor/abstractions': resolve(repoRoot, 'src/domains/editor/src/abstractions.ts'),
  '@mdv/editor': resolve(repoRoot, 'src/domains/editor/src/index.ts'),
  '@mdv/indexer/abstractions': resolve(repoRoot, 'src/domains/indexer/src/abstractions.ts'),
  '@mdv/indexer': resolve(repoRoot, 'src/domains/indexer/src/index.ts'),
  '@mdv/link-viewer/abstractions': resolve(repoRoot, 'src/domains/link-viewer/src/abstractions.ts'),
  '@mdv/link-viewer': resolve(repoRoot, 'src/domains/link-viewer/src/index.ts'),
  '@mdv/workspace/abstractions': resolve(repoRoot, 'src/domains/workspace/src/abstractions.ts'),
  '@mdv/workspace': resolve(repoRoot, 'src/domains/workspace/src/index.ts'),
  '@mdv/database': resolve(repoRoot, 'src/database/src/index.ts'),
  '@mdv/app-config/environment': resolve(repoRoot, 'src/config/src/environment-file.ts'),
  '@mdv/app-config': resolve(repoRoot, 'src/config/src/index.ts'),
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
    plugins: [react(), contentSecurityPolicy()],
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
