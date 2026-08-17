import type { Document, DocumentDraft } from '../model'
import type { DocumentService } from '../services/document-service'

/**
 * Entry point of the document side of the API domain.
 *
 * Controllers depend on this facade and nothing behind it, so the HTTP layer
 * can be replaced without touching a rule.
 */
export class DocumentFacade {
  /**
   * Creates the facade.
   *
   * @param documents - Service holding the rules.
   */
  public constructor(private readonly documents: DocumentService) {}

  /**
   * Lists the documents of one account.
   *
   * @param accountId - Owner whose documents to list.
   * @returns Every document the account owns.
   */
  public list(accountId: number): Promise<readonly Document[]> {
    return this.documents.list(accountId)
  }

  /**
   * Reads one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   * @returns The document.
   */
  public read(accountId: number, id: string): Promise<Document> {
    return this.documents.read(accountId, id)
  }

  /**
   * Stores a document, replacing any the account already had under that id.
   *
   * @param accountId - Owner the document belongs to.
   * @param id - Identifier of the document.
   * @param draft - Path, title and content to store.
   * @returns The stored document.
   */
  public save(accountId: number, id: string, draft: DocumentDraft): Promise<Document> {
    return this.documents.save(accountId, id, draft)
  }

  /**
   * Removes one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   */
  public remove(accountId: number, id: string): Promise<void> {
    return this.documents.remove(accountId, id)
  }
}
