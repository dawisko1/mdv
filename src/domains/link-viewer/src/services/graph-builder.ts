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
    return documents.map((entry) => ({
      id: entry.descriptor.id,
      title: entry.descriptor.title,
      path: entry.descriptor.path,
      degree: edges.filter(
        (edge) => edge.from === entry.descriptor.id || edge.to === entry.descriptor.id,
      ).length,
    }))
  }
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
