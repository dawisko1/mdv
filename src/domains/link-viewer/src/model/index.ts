import type { DocumentDescriptor, DocumentId } from '@mdv/editor'
import type { TextRange } from '@mdv/common'

/**
 * How a reference was written: `[[target]]`, `[label](target.md)`, or a
 * `[label]: target.md` definition.
 */
export type ReferenceStyle = 'wiki' | 'inline' | 'definition'

/**
 * One link from a document to another document of the workspace.
 */
export interface DocumentReference {
  /** Document the reference was written in. */
  readonly from: DocumentId
  /** Document the reference points at. */
  readonly to: DocumentId
  /** Heading slug inside the target, absent when the whole document is meant. */
  readonly anchor?: string
  /** Range of the whole link in the source document. */
  readonly range: TextRange
  /** Range of the target as written, which a rename rewrites. */
  readonly targetRange: TextRange
  /** Target as written, anchor excluded. */
  readonly raw: string
  /** How the link was written. */
  readonly style: ReferenceStyle
}

/**
 * Everything the graph knows about one document.
 */
export interface DocumentLinks {
  /** Identity of the document. */
  readonly descriptor: DocumentDescriptor
  /** References written in the document. */
  readonly references: readonly DocumentReference[]
  /** Heading slugs declared in the document. */
  readonly anchors: readonly string[]
}

/**
 * Node of the document graph.
 */
export interface GraphNode {
  /** Identifier of the document. */
  readonly id: DocumentId
  /** Display title. */
  readonly title: string
  /**
   * Absolute path of the document. For a node that does not exist yet this is
   * where it *would* be, which is what makes creating it a single click.
   */
  readonly path: string
  /** Number of edges touching the node. */
  readonly degree: number
  /**
   * True when nothing is written at that path.
   *
   * A reference to a document that does not exist is a node too. Leaving it
   * out hides the mistake, and hiding it is why a broken link survives: the
   * graph looked complete.
   */
  readonly missing: boolean
}

/**
 * Directed edge of the document graph.
 */
export interface GraphEdge {
  /** Source document. */
  readonly from: DocumentId
  /** Target document. */
  readonly to: DocumentId
  /** Anchor inside the target, when the reference names one. */
  readonly anchor?: string
  /** True when the target document or anchor does not exist. */
  readonly broken: boolean
}

/**
 * The whole document graph.
 */
export interface DocumentGraph {
  /** Documents of the workspace. */
  readonly nodes: readonly GraphNode[]
  /** References between documents. */
  readonly edges: readonly GraphEdge[]
}

/**
 * Placement of one node in the graph view.
 */
export interface NodePosition {
  /** Horizontal coordinate. */
  readonly x: number
  /** Vertical coordinate. */
  readonly y: number
}

/**
 * Result of laying the graph out on a plane.
 */
export interface GraphLayout {
  /** Position of every node, keyed by document identifier. */
  readonly positions: ReadonlyMap<DocumentId, NodePosition>
  /** Width of the laid-out area. */
  readonly width: number
  /** Height of the laid-out area. */
  readonly height: number
}
