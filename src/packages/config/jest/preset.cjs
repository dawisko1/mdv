/* eslint-disable */
const { pathsToModuleNameMapper } = require('ts-jest')
const path = require('node:path')

const repoRoot = path.resolve(__dirname, '../../../..')
const { compilerOptions } = require(path.join(repoRoot, 'tsconfig.base.json'))

/**
 * Shared Jest preset.
 *
 * Workspace packages are consumed straight from TypeScript source, so the
 * `paths` map in `tsconfig.base.json` is the single source of truth for module
 * resolution in tests as well as in the bundlers.
 */
module.exports = {
  testEnvironment: 'jsdom',
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  setupFilesAfterEnv: [path.join(__dirname, 'setup.cjs')],
  transform: {
    '^.+\\.(t|j)sx?$': [
      'ts-jest',
      {
        tsconfig: {
          jsx: 'react-jsx',
          module: 'CommonJS',
          moduleResolution: 'Node',
          esModuleInterop: true,
          isolatedModules: false,
          verbatimModuleSyntax: false,
        },
        diagnostics: { warnOnly: true },
      },
    ],
  },
  moduleNameMapper: {
    '\\.(css|less|scss)$': 'identity-obj-proxy',
    '\\.(svg|png|jpg|jpeg|gif|woff2?)$': path.join(__dirname, 'file-mock.cjs'),
    ...pathsToModuleNameMapper(compilerOptions.paths ?? {}, { prefix: `${repoRoot}/` }),
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  clearMocks: true,
  cacheDirectory: path.join(repoRoot, '.jest-cache'),
}
