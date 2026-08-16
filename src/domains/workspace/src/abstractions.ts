/**
 * Stable surface of the workspace domain.
 *
 * Value objects, interfaces, and tokens — including the capability tokens a
 * consumer resolves through the facade. The facade and every capability appear
 * as **types**: the container hands you one, you never build one. See
 * `@xmled/editor/abstractions` for the reasoning.
 *
 * The layout operations are absent on purpose. `isLeaf` and `isDirty` are
 * questions about a value object and live in the model; `splitPanel` and
 * `moveTab` are the domain changing its own state, and a view that can call
 * them can move a tab without the facade ever knowing.
 *
 * @packageDocumentation
 */
export * from './model'
export * from './contracts'
export * from './tokens'

export type { WorkspaceFacade } from './facade/workspace-facade'
export type { PlacementCapability } from './modules/placement/placement-service'
export type { DocumentSyncCapability, DocumentSynced } from './modules/sync/document-sync-service'
export type { WorkspaceContext, WorkspaceModule } from './modules/workspace-module'
// A thrown value is part of the contract: a caller that resolves a capability
// has to be able to catch this one.
export { CapabilityNotMountedError } from './modules/workspace-module'
