import type { TextRange } from '@xmled/common'
import type { Diagnostic, DiagnosticInput, DiagnosticProvider } from '@xmled/editor'
import type { ReferenceReader } from '../contracts'
import type { LinkFacade } from '../facade/link-facade'

/**
 * Reports references whose target document or anchor does not exist.
 *
 * Registered into the editor's diagnostic registry, which is how the graph
 * extends the editor without the editor depending on the graph.
 */
export class LinkDiagnosticProvider implements DiagnosticProvider {
  /** {@inheritDoc @xmled/editor#DiagnosticProvider.id} */
  public readonly id = 'broken-reference'

  /**
   * Creates the provider.
   *
   * @param reader - Extracts the references of the analysed document.
   * @param links - Facade answering whether a target exists.
   */
  public constructor(
    private readonly reader: ReferenceReader,
    private readonly links: LinkFacade,
  ) {}

  /** {@inheritDoc @xmled/editor#DiagnosticProvider.provide} */
  public provide(input: DiagnosticInput): readonly Diagnostic[] {
    const known = new Set(this.links.documentsIndexed().map((document) => document.id))
    return this.reader
      .references(input.documentId, input.tree)
      .flatMap((reference) =>
        this.checkTarget(reference.to, reference.anchor, reference.range, known),
      )
  }

  /** Produces a diagnostic when a target cannot be resolved. */
  private checkTarget(
    target: string,
    anchor: string | undefined,
    range: TextRange,
    known: ReadonlySet<string>,
  ): Diagnostic[] {
    if (!known.has(target)) {
      return [
        {
          message: `Unknown document “${target}”`,
          range,
          severity: 'warning',
          source: 'link',
          code: 'unknown-document',
        },
      ]
    }
    if (anchor && !this.links.anchorsOf(target).includes(anchor)) {
      return [
        {
          message: `Document “${target}” declares no anchor “${anchor}”`,
          range,
          severity: 'warning',
          source: 'link',
          code: 'unknown-anchor',
        },
      ]
    }
    return []
  }
}
