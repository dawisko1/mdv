import type { DocumentId } from '@xmled/editor'
import type { GraphAssembler } from '../contracts'
import type { DocumentGraph, DocumentLinks, GraphEdge, GraphNode } from '../model'

/**
 * Assembles the document graph and marks the edges that lead nowhere.
 */
export class GraphBuilder implements GraphAssembler {
  /** {@inheritDoc GraphAssembler.build} */
  public build(documents: readonly DocumentLinks[]): DocumentGraph {
    const anchors = new Map<DocumentId, ReadonlySet<string>>(
      documents.map((entry) => [entry.descriptor.id, new Set(entry.anchors)]),
    )
    const edges = documents.flatMap((entry) => this.edgesOf(entry, anchors))
    return { nodes: this.nodesOf(documents, edges), edges }
  }

  /** Turns the references of one document into edges. */
  private edgesOf(
    entry: DocumentLinks,
    anchors: ReadonlyMap<DocumentId, ReadonlySet<string>>,
  ): GraphEdge[] {
    return entry.references.map((reference) => ({
      from: reference.from,
      to: reference.to,
      broken: !isResolvable(reference.to, reference.anchor, anchors),
      ...(reference.anchor ? { anchor: reference.anchor } : {}),
    }))
  }

  /** Builds the node list, counting the edges touching each document. */
  private nodesOf(documents: readonly DocumentLinks[], edges: readonly GraphEdge[]): GraphNode[] {
    const degreeOf = (id: DocumentId): number =>
      edges.filter((edge) => edge.from === id || edge.to === id).length
    const present = documents.map((entry) => ({
      id: entry.descriptor.id,
      title: entry.descriptor.title,
      path: entry.descriptor.path,
      degree: degreeOf(entry.descriptor.id),
      missing: false,
    }))
    return [...present, ...this.missingNodes(documents, edges, degreeOf)]
  }

  /**
   * Builds a node for every document referred to but never written.
   *
   * The path is derived rather than known, because nothing on disk can tell
   * us: it is the identifier under the same root the referring documents sit
   * in, which is exactly where creating it should put it.
   */
  private missingNodes(
    documents: readonly DocumentLinks[],
    edges: readonly GraphEdge[],
    degreeOf: (id: DocumentId) => number,
  ): GraphNode[] {
    const known = new Set(documents.map((entry) => entry.descriptor.id))
    const absent = new Set(
      edges.filter((edge) => edge.broken && !known.has(edge.to)).map((edge) => edge.to),
    )
    const root = commonRoot(documents.map((entry) => entry.descriptor.path))
    return [...absent].map((id) => ({
      id,
      title: id,
      path: root ? `${root}/${id}.xml` : `${id}.xml`,
      degree: degreeOf(id),
      missing: true,
    }))
  }
}

/** Longest folder prefix shared by every indexed document. */
function commonRoot(paths: readonly string[]): string | null {
  const folders = paths.map((path) => path.replace(/\\/g, '/').split('/').slice(0, -1))
  const first = folders[0]
  if (!first) {
    return null
  }
  const shared = first.filter((segment, index) =>
    folders.every((parts) => parts[index] === segment),
  )
  return shared.length > 0 ? shared.join('/') : null
}

/** Tests whether a target document, and anchor when given, exists. */
function isResolvable(
  target: DocumentId,
  anchor: string | undefined,
  anchors: ReadonlyMap<DocumentId, ReadonlySet<string>>,
): boolean {
  const known = anchors.get(target)
  if (!known) {
    return false
  }
  return anchor === undefined || known.has(anchor)
}
