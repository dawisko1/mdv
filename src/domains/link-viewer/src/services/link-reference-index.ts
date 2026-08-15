import type { DocumentDescriptor, DocumentId, ReferenceIndexPort } from '@xmled/editor'
import type { LinkFacade } from '../facade/link-facade'

/**
 * Adapts the link index to the port the editor completes against.
 *
 * Binding this implementation over the editor's null default is what turns
 * `<reference to="…">` into an autocompleting field, without either domain
 * importing the other's services.
 */
export class LinkReferenceIndex implements ReferenceIndexPort {
  /**
   * Creates the adapter.
   *
   * @param links - Facade owning the index.
   */
  public constructor(private readonly links: LinkFacade) {}

  /** {@inheritDoc @xmled/editor#ReferenceIndexPort.documents} */
  public documents(): readonly DocumentDescriptor[] {
    return this.links.documentsIndexed()
  }

  /** {@inheritDoc @xmled/editor#ReferenceIndexPort.anchors} */
  public anchors(documentId: DocumentId): readonly string[] {
    return this.links.anchorsOf(documentId)
  }
}
