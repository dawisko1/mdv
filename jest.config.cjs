/* eslint-disable */
const preset = require('./src/packages/config/jest/preset.cjs')

/**
 * Root Jest configuration.
 *
 * Tests live next to the code they cover (`*.test.ts` / `*.test.tsx`); this
 * root config is the only place the workspace module graph is described.
 */
module.exports = {
  ...preset,
  rootDir: __dirname,
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  collectCoverageFrom: [
    'src/domains/**/src/**/*.{ts,tsx}',
    'src/packages/**/src/**/*.{ts,tsx}',
    '!**/*.test.{ts,tsx}',
    '!**/index.ts',
  ],
  // Kept out of the source tree and out of git: a coverage run is a build
  // artifact of a development machine, not part of the product. Everything
  // disposable a dev run produces goes to the same place.
  coverageDirectory: 'dev-artifacts/coverage',
  coverageReporters: [
    // What a person reads in the terminal, and what they open afterwards.
    'text-summary',
    'html',
    // What a machine reads: `lcov.info` for editors and CI annotations,
    // `coverage-summary.json` for anything computing a number from it.
    'lcov',
    'json-summary',
  ],
}
