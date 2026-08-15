/**
 * Fakes.
 *
 * Working in-memory implementations of every port the product depends on.
 * They are *fakes*, not stubs or mocks: each one really behaves like the thing
 * it replaces, only without durable storage.
 *
 * The package exists because three consumers need the same set — the test
 * suites, Storybook, and any demo build of the workbench — and two of those
 * run in a browser. **Nothing here may import a Node built-in**, which is what
 * keeps a bundler from dragging `node:sqlite` or `node:fs` into a web bundle.
 *
 * @packageDocumentation
 */
export * from './memory-file-system'
export * from './memory-preferences-repository'
export * from './memory-session-repository'
export * from './memory-document-gateway'
export * from './fixed-clock'
export * from './memory-logger'
export * from './sample-workspace'
export * from './in-memory-runtime'
