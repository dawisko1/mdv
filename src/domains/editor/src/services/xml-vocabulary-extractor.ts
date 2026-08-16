import type { DocumentParser, VocabularyExtractor, VocabularyObservation } from '../contracts'
import type { XmlElement, XmlNode } from '../model'

/**
 * Reads the markup vocabulary of an XML document.
 *
 * This is the editor's contribution to the workspace index: the knowledge of
 * what counts as vocabulary in XML stays here, while the counting, storing,
 * and querying of it belongs to whichever index the host installed.
 */
export class XmlVocabularyExtractor implements VocabularyExtractor {
  /**
   * Creates the extractor.
   *
   * @param parser - Produces the tree the vocabulary is read from.
   */
  public constructor(private readonly parser: DocumentParser) {}

  /** {@inheritDoc VocabularyExtractor.extract} */
  public extract(source: string): readonly VocabularyObservation[] {
    const found: VocabularyObservation[] = []
    this.visit(this.parser.parse(source).roots, null, found)
    return found
  }

  /** Walks the tree, recording every element it meets. */
  private visit(
    nodes: readonly XmlNode[],
    parent: string | null,
    sink: VocabularyObservation[],
  ): void {
    for (const node of nodes) {
      if (node.kind !== 'element') {
        continue
      }
      this.record(node, parent, sink)
      this.visit(node.children, node.name, sink)
    }
  }

  /** Records what one element contributes. */
  private record(element: XmlElement, parent: string | null, sink: VocabularyObservation[]): void {
    sink.push({ kind: 'element', term: element.name })
    if (parent) {
      sink.push({ kind: 'child', term: element.name, context: parent })
    }
    for (const attribute of element.attributes) {
      sink.push({ kind: 'attribute', term: attribute.name, context: element.name })
      if (attribute.value.length > 0) {
        sink.push({
          kind: 'value',
          term: attribute.value,
          context: `${element.name}@${attribute.name}`,
        })
      }
    }
  }
}
