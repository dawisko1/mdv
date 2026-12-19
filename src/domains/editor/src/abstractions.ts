/**
 * Stable surface of the editor domain.
 *
 * This is what a consumer outside the composition root is allowed to see: the
 * value objects, the interfaces, and the tokens to resolve them by. The facade
 * appears as a **type** only — you receive one from the container, you never
 * build one.
 *
 * Nothing concrete is reachable from here, which is the point: a view that can
 * name `MarkdownFormatter` can construct it, and a container that can be bypassed
 * by autocomplete is a convention rather than an architecture.
 *
 * @packageDocumentation
 */
export * from './model'
export * from './contracts'
export * from './tokens'

export type { DocumentProblems, EditorFacade } from './facade/editor-facade'
export type { FixOutcome, QuickFix } from './services/quick-fix-service'
export type {
  DocumentMatch,
  DocumentSearchOptions,
  DocumentSearchOutcome,
} from './services/document-search-service'
export type { CorrectionSweep } from './services/document-correction-service'
export type { DiagnosticSweep, PlacedDiagnostic } from './services/document-diagnostic-service'
