import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import tsdoc from 'eslint-plugin-tsdoc'
import prettier from 'eslint-config-prettier'

/**
 * Domains whose implementation only `src/config` may name (ADR 023).
 */
const DOMAIN_ENTRIES = [
  '@mdv/editor',
  '@mdv/workspace',
  '@mdv/link-viewer',
  '@mdv/indexer',
  '@mdv/storage',
]

/**
 * Packages owning a service the container holds exactly one of.
 *
 * A second `Logger` writes with a different scope and threshold; a second
 * `NotificationCentre` collects messages nothing renders, which looks like
 * silence rather than like a failure.
 */
const CONTAINER_PACKAGES = [
  '@mdv/observability',
  '@mdv/notifications',
  '@mdv/events',
  '@mdv/theme',
]

/** Node built-ins, which no browser bundle may reach (ADR 014). */
const NODE_BUILTINS = {
  group: ['node:*', 'fs', 'path', 'crypto', 'os', 'child_process'],
  message: 'This file is bundled for a browser. Node-only code belongs behind its own entry point.',
}

/**
 * Builds a `no-restricted-imports` setting.
 *
 * Flat config *replaces* a rule rather than merging it when two blocks set the
 * same one for overlapping files, so every scope has to state its whole
 * restriction in a single block. Splitting them once left the second block
 * silently inert, which is a guard that reads as protection and is not.
 *
 * @param names - Package entry points to forbid.
 * @param patterns - Import patterns to forbid.
 * @returns The configured rule.
 */
function restrictImports(names, patterns = []) {
  return [
    'error',
    {
      paths: names.map((name) => ({
        name,
        message: `Import ${name}/abstractions instead: tokens, contracts and model. The full entry point carries the provider and everything the container owns, and belongs to hosts and src/config.`,
      })),
      ...(patterns.length > 0 ? { patterns } : {}),
    },
  ]
}

/**
 * Flat ESLint configuration shared by every workspace.
 *
 * The rules encode the non-functional requirements of the project: no `any`,
 * explicit module boundaries and TSDoc on exported symbols.
 */
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/out/**',
      '**/coverage/**',
      '**/storybook-static/**',
      'architecture/generated/**',
      // Generated output is never linted: it is not ours to fix, and a change
      // in a generator would otherwise break the build.
      'src/apps/api_docs/generated/**',
      'src/apps/api/src/generated/**',
      'src/apps/docs/public/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { tsdoc },
    languageOptions: {
      parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
    },
    rules: {
      'tsdoc/syntax': 'warn',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-imports': ['warn', { prefer: 'type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
    },
  },
  {
    files: ['**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  // ---------------------------------------------------------------------
  // Module boundaries. One block per scope, and every scope states its whole
  // restriction: a second block setting `no-restricted-imports` for the same
  // files would replace this one rather than add to it.
  // ---------------------------------------------------------------------
  {
    // An app composes a host. It mounts drivers deliberately — a log driver, a
    // storage driver — so the container packages stay open to it; a domain's
    // implementation never does (ADR 023).
    files: ['src/apps/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrictImports(DOMAIN_ENTRIES) },
  },
  {
    // A domain may reach for the instrument and the notification centre, but
    // only through their stable surface.
    files: ['src/domains/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrictImports(CONTAINER_PACKAGES) },
  },
  {
    // Shared packages get both restrictions. The three packages with a job
    // that requires the full entry point are handled below.
    files: ['src/packages/**/*.{ts,tsx}'],
    ignores: [
      '**/*.test.{ts,tsx}',
      'src/packages/fakes/**',
      'src/packages/storage-drivers/**',
      'src/packages/observability/**',
      'src/packages/notifications/**',
      'src/packages/events/**',
      'src/packages/theme/**',
    ],
    rules: {
      'no-restricted-imports': restrictImports([...DOMAIN_ENTRIES, ...CONTAINER_PACKAGES]),
    },
  },
  {
    // The fakes supply host boundaries in memory, which means constructing the
    // very drivers everything else is kept away from. They still run in a
    // browser: a Node import here broke the Storybook bundle once (ADR 014).
    files: ['src/packages/fakes/src/**/*.ts'],
    ignores: ['src/packages/fakes/src/**/*.test.ts'],
    rules: { 'no-restricted-imports': restrictImports(DOMAIN_ENTRIES, [NODE_BUILTINS]) },
  },
  {
    // Every storage driver except the Node one has to survive a browser
    // bundle; the Node driver is reachable only through the `/node` subpath,
    // which is what keeps the two apart (ADR 024).
    files: ['src/packages/storage-drivers/src/**/*.ts'],
    ignores: [
      'src/packages/storage-drivers/src/node-storage-driver.ts',
      'src/packages/storage-drivers/src/text-encoding.ts',
      'src/packages/storage-drivers/src/**/*.test.ts',
    ],
    rules: {
      'no-restricted-imports': restrictImports(
        [...DOMAIN_ENTRIES, ...CONTAINER_PACKAGES],
        [NODE_BUILTINS],
      ),
    },
  },
  {
    // The one file allowed to import Node, and still not allowed to reach past
    // a domain's stable surface.
    files: [
      'src/packages/storage-drivers/src/node-storage-driver.ts',
      'src/packages/storage-drivers/src/text-encoding.ts',
    ],
    rules: {
      'no-restricted-imports': restrictImports([...DOMAIN_ENTRIES, ...CONTAINER_PACKAGES]),
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'tests/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      'tsdoc/syntax': 'off',
    },
  },
  prettier,
)
