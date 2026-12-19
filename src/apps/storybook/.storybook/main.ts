import { resolve } from 'node:path'
import { browserEnvironmentDefine } from '../../../config/src/browser-environment'

const repoRoot = resolve(__dirname, '../../../..')

/**
 * Minimal shape of the Vite configuration Storybook hands to `viteFinal`.
 */
interface ViteConfigLike {
  resolve?: { alias?: Record<string, string> }
  define?: Record<string, string>
  envDir?: string
}

/**
 * Storybook configuration.
 *
 * The workspace packages are aliased to their sources, exactly as the desktop
 * and web hosts do, so a story renders the same code the product ships.
 */
const config = {
  stories: ['../stories/**/*.stories.tsx'],
  addons: ['@storybook/addon-essentials'],
  framework: { name: '@storybook/react-vite', options: {} },
  core: { disableTelemetry: true },

  /**
   * Adds the workspace aliases to the Vite configuration.
   *
   * @param base - Configuration Storybook built.
   * @returns The configuration with the workspace aliases merged in.
   */
  viteFinal(base: ViteConfigLike): ViteConfigLike {
    return {
      ...base,
      envDir: repoRoot,
      // A story runs in a browser, which has no `process.env`; without this the
      // settings the config layer reads all fall back to their defaults, and a
      // story stops being a fair test of the product (ADR 035).
      define: { ...base.define, ...browserEnvironmentDefine(repoRoot) },
      resolve: {
        ...base.resolve,
        alias: {
          ...base.resolve?.alias,
          '@mdv/ui/styles.css': resolve(repoRoot, 'src/packages/ui/src/styles/tokens.css'),
          '@mdv/common': resolve(repoRoot, 'src/packages/common/src/index.ts'),
          '@mdv/ioc': resolve(repoRoot, 'src/packages/ioc/src/index.ts'),
          '@mdv/ui': resolve(repoRoot, 'src/packages/ui/src/index.ts'),
          '@mdv/workbench': resolve(repoRoot, 'src/packages/workbench/src/index.ts'),
          '@mdv/notifications/abstractions': resolve(
            repoRoot,
            'src/packages/notifications/src/abstractions.ts',
          ),
          '@mdv/events/abstractions': resolve(
            repoRoot,
            'src/packages/events/src/abstractions.ts',
          ),
          '@mdv/theme/abstractions': resolve(repoRoot, 'src/packages/theme/src/abstractions.ts'),
          '@mdv/theme': resolve(repoRoot, 'src/packages/theme/src/index.ts'),
          '@mdv/events': resolve(repoRoot, 'src/packages/events/src/index.ts'),
          '@mdv/notifications': resolve(repoRoot, 'src/packages/notifications/src/index.ts'),
          '@mdv/tasks/abstractions': resolve(repoRoot, 'src/packages/tasks/src/abstractions.ts'),
          '@mdv/tasks': resolve(repoRoot, 'src/packages/tasks/src/index.ts'),
          '@mdv/observability/abstractions': resolve(
            repoRoot,
            'src/packages/observability/src/abstractions.ts',
          ),
          '@mdv/observability': resolve(repoRoot, 'src/packages/observability/src/index.ts'),
          '@mdv/storage-drivers': resolve(repoRoot, 'src/packages/storage-drivers/src/index.ts'),
          '@mdv/storage/abstractions': resolve(
            repoRoot,
            'src/domains/storage/src/abstractions.ts',
          ),
          '@mdv/storage': resolve(repoRoot, 'src/domains/storage/src/index.ts'),
          // The subpath alias is listed first: Vite matches in declaration
          // order, and the bare name would otherwise swallow `/abstractions`.
          '@mdv/editor/abstractions': resolve(repoRoot, 'src/domains/editor/src/abstractions.ts'),
          '@mdv/editor': resolve(repoRoot, 'src/domains/editor/src/index.ts'),
          '@mdv/indexer/abstractions': resolve(
            repoRoot,
            'src/domains/indexer/src/abstractions.ts',
          ),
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
          // Never alias @mdv/testing here: it reaches Node-only doubles and
          // a browser bundle cannot resolve them. Stories use the fakes.
          '@mdv/fakes': resolve(repoRoot, 'src/packages/fakes/src/index.ts'),
        },
      },
    }
  },
}

export default config
