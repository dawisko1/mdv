import type { DocumentId, XmlDocumentTree } from '@xmled/editor'
import type { DocumentGraph, DocumentLinks, DocumentReference, GraphLayout } from '../model'

/**
 * Reads references and anchors out of a parsed document.
 */
export interface ReferenceReader {
  /**
   * Extracts the links of one document.
   *
   * @param documentId - Identifier of the document.
   * @param tree - Parsed document.
   * @returns The references found in the document.
   */
  references(documentId: DocumentId, tree: XmlDocumentTree): readonly DocumentReference[]

  /**
   * Extracts the anchors of one document.
   *
   * @param tree - Parsed document.
   * @returns The `id` attribute values declared in the document.
   */
  anchors(tree: XmlDocumentTree): readonly string[]
}

/**
 * Stores what is known about each document of the workspace.
 */
export interface LinkRepository {
  /**
   * Stores the links of a document, replacing any previous entry.
   *
   * @param links - Links of the document.
   */
  put(links: DocumentLinks): void

  /**
   * Reads the links of a document.
   *
   * @param id - Identifier of the document.
   * @returns The links, or `null` when the document is unknown.
   */
  get(id: DocumentId): DocumentLinks | null

  /**
   * Lists every indexed document.
   *
   * @returns The links of every document, in insertion order.
   */
  all(): readonly DocumentLinks[]

  /**
   * Forgets a document.
   *
   * @param id - Identifier of the document to forget.
   */
  remove(id: DocumentId): void

  /**
   * Forgets everything.
   *
   * A full sweep of a workspace replaces the index rather than adding to it;
   * without this, opening a second folder drew both workspaces as one graph.
   */
  clear(): void
}

/**
 * Assembles the graph from the indexed documents.
 */
export interface GraphAssembler {
  /**
   * Builds the graph.
   *
   * @param documents - Links of every indexed document.
   * @returns Nodes and edges, with broken edges marked.
   */
  build(documents: readonly DocumentLinks[]): DocumentGraph
}

/**
 * Places graph nodes on a plane.
 */
export interface GraphLayoutPort {
  /**
   * Lays out a graph.
   *
   * @param graph - Graph to place.
   * @param width - Width of the target area.
   * @param height - Height of the target area.
   * @returns The position of every node.
   */
  layout(graph: DocumentGraph, width: number, height: number): GraphLayout
}
