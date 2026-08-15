/**
 * Test support shared by every suite.
 *
 * Two kinds of things live behind this entry point:
 *
 * - the browser-safe fakes, re-exported from `@xmled/fakes` so a test needs
 *   only one import;
 * - the doubles that genuinely need Node — a real SQLite engine, a recording
 *   connection — which must **never** be imported by an app, because a
 *   bundler would then try to resolve `node:sqlite` for the browser.
 *
 * Storybook and the web app import `@xmled/fakes` directly for that reason.
 *
 * @packageDocumentation
 */
export * from '@xmled/fakes'

export * from './stubs/recording-connection'
export * from './stubs/node-sqlite-connection'
