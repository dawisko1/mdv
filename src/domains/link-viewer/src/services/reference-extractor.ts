import { unique } from '@xmled/common'
import type { DocumentId, XmlDocumentTree, XmlElement } from '@xmled/editor'
import type { ReferenceReader } from '../contracts'
import type { DocumentReference } from '../model'

const REFERENCE_ELEMENT = 'reference'
const TARGET_ATTRIBUTE = 'to'
const ANCHOR_ATTRIBUTE = 'id'

/**
 * Reads the link structure of a document.
 *
 * A link is written as `<reference to="doc#anchor" />`; the anchor part is
 * optional and points at an element carrying a matching `id`.
 */
export class ReferenceExtractor implements ReferenceReader {
  /** {@inheritDoc ReferenceReader.references} */
  public references(documentId: DocumentId, tree: XmlDocumentTree): readonly DocumentReference[] {
    return tree.elements
      .filter((element) => element.name === REFERENCE_ELEMENT)
      .flatMap((element) => this.readReference(documentId, element))
  }

  /** {@inheritDoc ReferenceReader.anchors} */
  public anchors(tree: XmlDocumentTree): readonly string[] {
    return unique(
      tree.elements
        .map((element) => element.attributes.find((item) => item.name === ANCHOR_ATTRIBUTE)?.value)
        .filter((value): value is string => Boolean(value)),
    )
  }

  /** Turns one reference element into a reference, dropping empty targets. */
  private readReference(documentId: DocumentId, element: XmlElement): DocumentReference[] {
    const target = element.attributes.find((item) => item.name === TARGET_ATTRIBUTE)
    if (!target || target.value.trim().length === 0) {
      return []
    }
    const [to = '', anchor] = target.value.trim().split('#')
    return [
      {
        from: documentId,
        to,
        range: element.range,
        raw: target.value,
        ...(anchor ? { anchor } : {}),
      },
    ]
  }
}
