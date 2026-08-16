import type { NodeKind } from '@xmled/storage/abstractions'
import type { DocumentTransfer } from './document-transfer'

/**
 * Media type identifying a storage node dragged inside the workbench.
 *
 * Distinct from a document drag, which opens a file, and from a tab drag,
 * which relocates a view. This one changes what is on disk, so a drop zone
 * must be able to tell it apart before it accepts anything.
 */
export const NODE_MEDIA_TYPE = 'application/x-xmled-node'

/**
 * A node being dragged, as it travels on the transfer.
 */
export interface DraggedNode {
  /** Where the node is now. */
  readonly path: string
  /** Whether it holds bytes or other nodes. */
  readonly kind: NodeKind
}

/**
 * Describes a dragged node on a transfer.
 *
 * No `text/plain` copy, for the reason given on `writeDocument`: an editor
 * would insert it into the open document as prose.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @param node - Node being dragged.
 */
export function writeNode(transfer: DocumentTransfer, node: DraggedNode): void {
  transfer.setData(NODE_MEDIA_TYPE, `${node.kind}:${node.path}`)
}

/**
 * Reads the node a transfer carries.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @returns The node, or `null` when the drag carries none.
 */
export function readNode(transfer: DocumentTransfer | null): DraggedNode | null {
  if (!transfer || !carriesNode(transfer)) {
    return null
  }
  const payload = transfer.getData(NODE_MEDIA_TYPE)
  const separator = payload.indexOf(':')
  if (separator === -1) {
    return null
  }
  const kind = payload.slice(0, separator)
  const path = payload.slice(separator + 1)
  return path && (kind === 'file' || kind === 'folder') ? { path, kind } : null
}

/**
 * Tests whether a transfer carries a storage node.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @returns True when a node is being moved.
 */
export function carriesNode(transfer: DocumentTransfer | null): boolean {
  return Boolean(transfer && [...transfer.types].includes(NODE_MEDIA_TYPE))
}
