import type { Registry } from '@mdv/ioc'
import type { DiagnosticInput, DiagnosticProvider, LanguageCheck } from '../contracts'
import type { Diagnostic } from '../model'

/**
 * Merges the diagnostics contributed by every registered provider.
 *
 * The editor knows nothing about who contributes: the link viewer registers
 * its broken-reference provider in the container, and the editor picks it up.
 */
export class DiagnosticService {
  /**
   * Creates the service.
   *
   * @param providers - Registry populated by the service providers.
   */
  public constructor(private readonly providers: Registry<DiagnosticProvider>) {}

  /**
   * Collects the diagnostics of a document.
   *
   * @param input - Document under analysis.
   * @returns The diagnostics, ordered by position then severity.
   */
  public collect(input: DiagnosticInput): readonly Diagnostic[] {
    return this.providers
      .all()
      .flatMap((provider) => provider.provide(input))
      .sort((left, right) => left.range.start - right.range.start)
  }
}

/**
 * Reports the structural problems found while parsing.
 */
export class SyntaxDiagnosticProvider implements DiagnosticProvider {
  /** {@inheritDoc DiagnosticProvider.id} */
  public readonly id = 'markdown-syntax'

  /** {@inheritDoc DiagnosticProvider.provide} */
  public provide(input: DiagnosticInput): readonly Diagnostic[] {
    return input.partial
      ? input.tree.diagnostics.filter((finding) => !isCompleteness(finding))
      : input.tree.diagnostics
  }
}

/** Codes that assert the document is whole, which a fragment is not. */
const COMPLETENESS_CODES: ReadonlySet<string> = new Set([
  'unclosed-fence',
  'unknown-local-anchor',
  'heading-increment',
])

/**
 * Reports whether a finding is about the document being complete.
 *
 * These are the only findings a window can invent — a fence closed after the
 * window, a heading above it — while everything else is as wrong inside a
 * fragment as it is anywhere. Suppressing exactly these keeps the rest of the check working on a
 * document too large to read whole (ADR 034).
 *
 * @param finding - Diagnostic to judge.
 * @returns True when it asserts something about the whole document.
 */
function isCompleteness(finding: Diagnostic): boolean {
  return finding.code !== undefined && COMPLETENESS_CODES.has(finding.code)
}

/**
 * Reports the natural language problems found in prose.
 */
export class LanguageDiagnosticProvider implements DiagnosticProvider {
  /** {@inheritDoc DiagnosticProvider.id} */
  public readonly id = 'language'

  /**
   * Creates the provider.
   *
   * @param checker - Language check to delegate to.
   */
  public constructor(private readonly checker: LanguageCheck) {}

  /** {@inheritDoc DiagnosticProvider.provide} */
  public provide(input: DiagnosticInput): readonly Diagnostic[] {
    return this.checker.check(input.tree)
  }
}
