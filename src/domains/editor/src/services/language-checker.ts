import type { LanguageCheck, LanguageRule } from '../contracts'
import type { Diagnostic, XmlDocumentTree, XmlNode } from '../model'

/**
 * Runs the language rules over every stretch of prose in a document.
 *
 * Markup carries no natural language, so only character data is inspected;
 * whitespace-only nodes are skipped.
 */
export class LanguageChecker implements LanguageCheck {
  /**
   * Creates the checker.
   *
   * @param rules - Rules applied to each text node, in order.
   */
  public constructor(private readonly rules: readonly LanguageRule[]) {}

  /** {@inheritDoc LanguageCheck.check} */
  public check(tree: XmlDocumentTree): readonly Diagnostic[] {
    return this.collectProse(tree.roots).flatMap((node) =>
      this.rules.flatMap((rule) => rule.apply(node.text, node.range.start)),
    )
  }

  /** Gathers every non-blank text node of the tree, in document order. */
  private collectProse(nodes: readonly XmlNode[]): Extract<XmlNode, { kind: 'text' }>[] {
    const prose: Extract<XmlNode, { kind: 'text' }>[] = []
    for (const node of nodes) {
      if (node.kind === 'text' && !node.blank) {
        prose.push(node)
      } else if (node.kind === 'element') {
        prose.push(...this.collectProse(node.children))
      }
    }
    return prose
  }
}
