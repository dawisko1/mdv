import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import tsdoc from 'eslint-plugin-tsdoc'
import prettier from 'eslint-config-prettier'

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
  {
    // Every storage driver except the Node one has to survive a browser
    // bundle. The Node driver is reachable only through the `/node` subpath,
    // which is what keeps the two apart (ADR 024).
    files: ['src/packages/storage-drivers/src/**/*.ts'],
    ignores: [
      'src/packages/storage-drivers/src/node-storage-driver.ts',
      'src/packages/storage-drivers/src/**/*.test.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', 'fs', 'path', 'crypto', 'os', 'child_process'],
              message:
                'Only the Node driver may import Node. Anything here is bundled for a browser.',
            },
          ],
        },
      ],
    },
  },
  {
    // The fakes run in a browser (Storybook, and a demo build of the web app).
    // A Node import here once broke the Storybook bundle; see ADR 014.
    files: ['src/packages/fakes/src/**/*.ts'],
    ignores: ['src/packages/fakes/src/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', 'fs', 'path', 'crypto', 'os', 'child_process'],
              message:
                'The fakes must stay browser safe. Node-only doubles belong in tests/ instead.',
            },
          ],
        },
      ],
    },
  },
  {
    // Outside the composition root, a domain is reachable only through its
    // stable surface. The full entry point carries the provider and every
    // concrete service, and a view that can name `XmlFormatter` can construct
    // one — which is the container quietly stopping being the single source of
    // truth. `src/config` composes the product and is exempt by omission
    // (ADR 023).
    files: ['src/apps/**/*.{ts,tsx}', 'src/packages/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            '@xmled/editor',
            '@xmled/workspace',
            '@xmled/link-viewer',
            '@xmled/indexer',
            '@xmled/storage',
          ].map((name) => ({
            name,
            message: `Import ${name}/abstractions instead: tokens, contracts and model. Only src/config may name a domain's implementation.`,
          })),
        },
      ],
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
