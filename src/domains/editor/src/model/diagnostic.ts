import type { TextRange } from '@mdv/common'

/**
 * Importance of a diagnostic, driving how the view decorates it.
 */
export type DiagnosticSeverity = 'error' | 'warning' | 'info' | 'hint'

/**
 * Subsystem a diagnostic originates from.
 */
export type DiagnosticSource = 'markdown' | 'language' | 'link' | string

/**
 * A problem reported against a range of documents.
 */
export interface Diagnostic {
  /** Human-readable description. */
  readonly message: string
  /** Range the problem applies to. */
  readonly range: TextRange
  /** Importance of the problem. */
  readonly severity: DiagnosticSeverity
  /** Subsystem that produced the diagnostic. */
  readonly source: DiagnosticSource
  /** Stable machine-readable identifier of the rule. */
  readonly code?: string
  /** Replacement texts offered as quick fixes. */
  readonly suggestions?: readonly string[]
}

/**
 * Builds a diagnostic.
 *
 * @param input - Fields of the diagnostic.
 * @returns The diagnostic value.
 */
export function diagnostic(input: Diagnostic): Diagnostic {
  return input
}
