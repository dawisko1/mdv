import type { DocumentRow } from '../../entities/document'
import type { Collection, PersistenceDriver } from '../drivers/driver'

/**
 * A document as the API domain knows it, without its storage bookkeeping.
 */
export interface DocumentRecord {
  /** Identifier the client addresses the document by. */
  readonly id: string
  /** Path inside the workspace, relative to its root. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** Markdown source. */
  readonly content: string
}

/**
 * Documents, stored through whatever driver the host bound.
 *
 * Like every repository here it names no engine and writes no statement, so
 * the same class serves PostgreSQL, SQLite and the in-memory driver — the
 * binding in the composition root decides which (ADR 017).
 *
 * Every method takes the owning account, and every query filters on it. The
 * document identifier is chosen by the client, so scoping is what keeps one
 * account from addressing another's row.
 */
export class DocumentRepository {
  private readonly documents: Collection<DocumentRow & Record<string, unknown>>

  /**
   * Creates the repository.
   *
   * @param driver - Engine the records live in.
   * @param clock - Source of the write timestamps.
   */
  public constructor(
    driver: PersistenceDriver,
    private readonly clock: { now(): number } = Date,
  ) {
    this.documents = driver.collection<DocumentRow & Record<string, unknown>>('documents')
  }

  /**
   * Lists every document of one account.
   *
   * @param accountId - Owner whose documents to list.
   * @returns The documents, ordered by path so the listing is stable.
   */
  public async listFor(accountId: number): Promise<readonly DocumentRecord[]> {
    const rows = await this.documents.find({
      where: { user_id: accountId },
      orderBy: { field: 'path', direction: 'asc' },
    })
    return rows.map(toRecord)
  }

  /**
   * Finds one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   * @returns The document, or `null` when the account has no such document.
   */
  public async findFor(accountId: number, id: string): Promise<DocumentRecord | null> {
    const row = await this.documents.findOne({ where: { user_id: accountId, document_id: id } })
    return row ? toRecord(row) : null
  }

  /**
   * Stores a document, replacing any the account already had under that id.
   *
   * @param accountId - Owner the document belongs to.
   * @param id - Identifier of the document.
   * @param draft - Path, title and content to store.
   * @returns The stored document.
   * @throws Error when the record cannot be read back after the write.
   */
  public async save(
    accountId: number,
    id: string,
    draft: Omit<DocumentRecord, 'id'>,
  ): Promise<DocumentRecord> {
    const now = this.clock.now()
    const existing = await this.documents.findOne({
      where: { user_id: accountId, document_id: id },
    })
    if (existing) {
      await this.documents.update(
        { user_id: accountId, document_id: id },
        { path: draft.path, title: draft.title, content: draft.content, updated_at: now },
      )
    } else {
      await this.documents.insert({
        user_id: accountId,
        document_id: id,
        path: draft.path,
        title: draft.title,
        content: draft.content,
        created_at: now,
        updated_at: now,
      })
    }
    const stored = await this.findFor(accountId, id)
    if (!stored) {
      throw new Error(`Document ${id} was not persisted`)
    }
    return stored
  }

  /**
   * Removes one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   * @returns True when a document was removed.
   */
  public async removeFor(accountId: number, id: string): Promise<boolean> {
    const where = { user_id: accountId, document_id: id }
    if (!(await this.documents.findOne({ where }))) {
      return false
    }
    await this.documents.remove(where)
    return true
  }
}

/** Maps a stored row onto the document the API exposes. */
function toRecord(row: DocumentRow): DocumentRecord {
  return { id: row.document_id, path: row.path, title: row.title, content: row.content }
}
