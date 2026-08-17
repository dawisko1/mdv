import type { DocumentRepository } from '../contracts'
import {
  DocumentNotFoundError,
  InvalidDocumentError,
  type Document,
  type DocumentDraft,
} from '../model'

/** Longest path the workspace accepts, so a request cannot grow a row without bound. */
const MAX_PATH_LENGTH = 1024

/**
 * Rules governing the documents of one workspace.
 *
 * The service owns what "a valid document" means and who may see one; the
 * repository owns where the bytes live. Every method takes the account
 * explicitly, because ownership is a rule, not a detail of storage.
 */
export class DocumentService {
  /**
   * Creates the service.
   *
   * @param documents - Persistence boundary the documents live behind.
   */
  public constructor(private readonly documents: DocumentRepository) {}

  /**
   * Lists the documents of one account.
   *
   * @param accountId - Owner whose documents to list.
   * @returns Every document the account owns.
   */
  public list(accountId: number): Promise<readonly Document[]> {
    return this.documents.listFor(accountId)
  }

  /**
   * Reads one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   * @returns The document.
   * @throws DocumentNotFoundError when the account owns no such document.
   */
  public async read(accountId: number, id: string): Promise<Document> {
    const found = await this.documents.findFor(accountId, this.identifier(id))
    if (!found) {
      throw new DocumentNotFoundError(id)
    }
    return found
  }

  /**
   * Stores a document, replacing any the account already had under that id.
   *
   * @param accountId - Owner the document belongs to.
   * @param id - Identifier of the document.
   * @param draft - Path, title and content to store.
   * @returns The stored document.
   * @throws InvalidDocumentError when the identifier or the path is unusable.
   */
  // Async so a refusal arrives as a rejected promise like every other failure;
  // validating before the first await would otherwise throw synchronously and
  // make callers handle the same refusal in two different ways.
  public async save(accountId: number, id: string, draft: DocumentDraft): Promise<Document> {
    const identifier = this.identifier(id)
    return this.documents.save(accountId, identifier, {
      path: this.path(draft.path, identifier),
      title: draft.title.trim() || identifier,
      content: draft.content,
    })
  }

  /**
   * Removes one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   * @throws DocumentNotFoundError when the account owns no such document.
   */
  public async remove(accountId: number, id: string): Promise<void> {
    if (!(await this.documents.removeFor(accountId, this.identifier(id)))) {
      throw new DocumentNotFoundError(id)
    }
  }

  /**
   * Accepts an identifier the client chose.
   *
   * @param id - Identifier as it arrived.
   * @returns The identifier, trimmed.
   * @throws InvalidDocumentError when it is empty or contains a separator.
   */
  private identifier(id: string): string {
    const trimmed = id.trim()
    if (!trimmed) {
      throw new InvalidDocumentError('A document needs an identifier')
    }
    // A separator here would let an identifier address another account's row
    // once it is used to build a path, so it is refused rather than escaped.
    if (/[\\/]/.test(trimmed)) {
      throw new InvalidDocumentError(`A document identifier may not contain a path separator`)
    }
    return trimmed
  }

  /**
   * Accepts a path the client chose.
   *
   * @param path - Path as it arrived, in any form.
   * @param identifier - Identifier the path falls back to.
   * @returns A workspace-relative path with no leading separator.
   * @throws InvalidDocumentError when the path escapes the workspace.
   */
  private path(path: string, identifier: string): string {
    const cleaned = path.trim().replace(/\\/g, '/').replace(/^\/+/, '')
    if (!cleaned) {
      return `${identifier}.xml`
    }
    if (cleaned.length > MAX_PATH_LENGTH) {
      throw new InvalidDocumentError('That path is too long')
    }
    // Stored paths are joined onto a root by whoever reads them back, so a
    // traversal segment would resolve outside the workspace.
    if (cleaned.split('/').includes('..')) {
      throw new InvalidDocumentError('A path may not leave the workspace')
    }
    return cleaned
  }
}
