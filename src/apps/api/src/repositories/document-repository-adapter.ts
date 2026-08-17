import type { Document, DocumentDraft, DocumentRepository } from '@xmled/api-domain'
import type { DocumentRepository as StoredDocuments } from '@xmled/database'

/**
 * Adapts the stored document repository to the contract of the API domain.
 *
 * The database package knows records, the domain knows documents; this adapter
 * is the only place that knows both, so either side can change alone.
 */
export class DocumentRepositoryAdapter implements DocumentRepository {
  /**
   * Creates the adapter.
   *
   * @param documents - Stored repository the calls are forwarded to.
   */
  public constructor(private readonly documents: StoredDocuments) {}

  /** {@inheritDoc @xmled/api-domain#DocumentRepository.listFor} */
  public listFor(accountId: number): Promise<readonly Document[]> {
    return this.documents.listFor(accountId)
  }

  /** {@inheritDoc @xmled/api-domain#DocumentRepository.findFor} */
  public findFor(accountId: number, id: string): Promise<Document | null> {
    return this.documents.findFor(accountId, id)
  }

  /** {@inheritDoc @xmled/api-domain#DocumentRepository.save} */
  public save(accountId: number, id: string, draft: DocumentDraft): Promise<Document> {
    return this.documents.save(accountId, id, draft)
  }

  /** {@inheritDoc @xmled/api-domain#DocumentRepository.removeFor} */
  public removeFor(accountId: number, id: string): Promise<boolean> {
    return this.documents.removeFor(accountId, id)
  }
}
