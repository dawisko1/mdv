import type { LanguageCheck, LanguageRule } from '../contracts'
import type { Diagnostic, MarkdownTree } from '../model'

/**
 * Runs the language rules over every stretch of prose in a document.
 *
 * Syntax carries no natural language, so only prose is inspected: the parser
 * has already blanked out code, link destinations, URLs and inline HTML,
 * keeping every offset where it was.
 */
export class LanguageChecker implements LanguageCheck {
  /**
   * Creates the checker.
   *
   * @param rules - Rules applied to each stretch of prose, in order.
   */
  public constructor(private readonly rules: readonly LanguageRule[]) {}

  /** {@inheritDoc LanguageCheck.check} */
  public check(tree: MarkdownTree): readonly Diagnostic[] {
    return tree.prose
      .filter((stretch) => stretch.text.trim().length > 0)
      .flatMap((stretch) =>
        this.rules.flatMap((rule) => rule.apply(stretch.text, stretch.range.start)),
      )
  }
}
