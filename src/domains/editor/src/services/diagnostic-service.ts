import type { Registry } from '@xmled/ioc'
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
  public readonly id = 'xml-syntax'

  /** {@inheritDoc DiagnosticProvider.provide} */
  public provide(input: DiagnosticInput): readonly Diagnostic[] {
    return input.tree.diagnostics
  }
}

/**
 * Reports the natural language problems found in character data.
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
