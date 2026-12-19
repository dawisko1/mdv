/**
 * Test support shared by every suite.
 *
 * Two kinds of things live behind this entry point:
 *
 * - the browser-safe fakes, re-exported from `@mdv/fakes` so a test needs
 *   only one import;
 * - the doubles that genuinely need Node — a real SQLite engine, a recording
 *   connection — which must **never** be imported by an app, because a
 *   bundler would then try to resolve `node:sqlite` for the browser.
 *
 * Storybook and the web app import `@mdv/fakes` directly for that reason.
 *
 * @packageDocumentation
 */
export * from '@mdv/fakes'

export * from './stubs/node-sqlite-connection'
