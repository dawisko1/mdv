/**
 * Workspace modules.
 *
 * Each module packages one capability and mounts it into the facade at boot.
 * See ADR 015 for why the domain grows this way rather than by adding methods
 * to a single object.
 *
 * @packageDocumentation
 */
export * from './workspace-module'
export * from './placement'
export * from './sync'
