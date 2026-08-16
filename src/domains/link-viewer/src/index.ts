/**
 * Link viewer domain.
 *
 * Turns `<reference to="doc#anchor" />` elements into a navigable graph:
 * outgoing links, backlinks, broken-link diagnostics, and a deterministic
 * layout for the graph view.
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: see the note in the storage domain's entry point.
export { LinkFacade } from './facade/link-facade'
export * from './provider'

export { ReferenceExtractor } from './services/reference-extractor'
export { GraphBuilder } from './services/graph-builder'
export { ForceLayout } from './services/force-layout'
export { LinkDiagnosticProvider } from './services/link-diagnostic-provider'
export { LinkReferenceIndex } from './services/link-reference-index'
export { InMemoryLinkRepository } from './repositories/in-memory-link-repository'
