import type { DocumentSchema, SchemaProvider } from '../contracts'
import type { DocumentId, XmlDocumentTree } from '../model'
import { SchemaIndex } from '@xmled/editor'

/**
 * Keeps one vocabulary per workspace and grows it as documents are opened and
 * saved, which is what makes completion document-based.
 */
export class IndexedSchemaProvider implements SchemaProvider {
  private readonly index = new SchemaIndex()

  /** {@inheritDoc SchemaProvider.schemaFor} */
  public schemaFor(_documentId: DocumentId): DocumentSchema {
    return this.index
  }

  /**
   * Adds the vocabulary of a document to the shared index.
   *
   * @param tree - Parsed document to learn from.
   */
  public learn(tree: XmlDocumentTree): void {
    this.index.learn(tree)
  }
}
