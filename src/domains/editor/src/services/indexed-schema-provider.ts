import type { DocumentSchema, LocalVocabulary } from '../contracts'
import type { DocumentId, XmlDocumentTree } from '../model'
import { SchemaIndex } from './schema-index'

/**
 * Keeps one vocabulary per session and grows it as documents are opened and
 * saved, which is what keeps completion working on markup that has never been
 * written to disk.
 *
 * What each document contributes is remembered separately so that teaching the
 * same document again replaces its contribution instead of adding to it — an
 * element renamed on Tuesday must not go on being proposed all week.
 */
export class IndexedSchemaProvider implements LocalVocabulary {
  private readonly documents = new Map<DocumentId, XmlDocumentTree>()

  private index = new SchemaIndex()

  /** {@inheritDoc LocalVocabulary.schemaFor} */
  public schemaFor(_documentId: DocumentId): DocumentSchema {
    return this.index
  }

  /** {@inheritDoc LocalVocabulary.learn} */
  public learn(documentId: DocumentId, tree: XmlDocumentTree): void {
    this.documents.set(documentId, tree)
    // Rebuilding beats subtracting: the corpus here is the handful of
    // documents touched in this session, and a rebuild cannot drift.
    this.index = SchemaIndex.fromTrees([...this.documents.values()])
  }
}
