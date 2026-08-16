/**
 * Storage drivers that need Node.
 *
 * A separate entry point on purpose: importing the package's main entry from a
 * browser bundle must never drag `node:fs` in with it. That mistake broke
 * Storybook once already (ADR 014), and a subpath is what keeps it from
 * happening again.
 *
 * @packageDocumentation
 */
export { NodeStorageDriver, type NodeStorageDriverOptions } from './node-storage-driver'
