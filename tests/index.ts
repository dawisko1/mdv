/**
 * Test support shared by every workspace.
 *
 * Only code common to several test suites belongs here: stubs, fixtures, and
 * sample data. Test files themselves live next to the code they cover.
 *
 * @packageDocumentation
 */
export * from './stubs/memory-file-system'
export * from './stubs/memory-repositories'
export * from './stubs/fixed-clock'
export * from './stubs/stub-document-gateway'
export * from './stubs/recording-connection'
export * from './stubs/node-sqlite-connection'
export * from './fixtures/documents'
