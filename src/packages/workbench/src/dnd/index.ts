/**
 * Drag and drop edge.
 *
 * The only corner of the product that knows a drag engine exists. It converts
 * pointer gestures into the workspace's own vocabulary — a `Placement` — and
 * asks the domain to act on it, so the workspace stays free of any drag
 * library and could be driven just as well by a command or a test (ADR 016).
 *
 * @packageDocumentation
 */
export * from './document-transfer'
export * from './node-transfer'
export * from './use-document-drag'
export * from './use-node-drag'
export * from './use-tab-drag'
export * from './use-document-drop'
export * from './drop-indicator'
