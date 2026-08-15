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
}
