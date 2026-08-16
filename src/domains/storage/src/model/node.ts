import { baseName, normalisePath, parentOf } from './path'

/**
 * What a node is: something that holds bytes, or something that holds nodes.
 */
export type NodeKind = 'file' | 'folder'

/**
 * One entry of a storage, as the domain sees it.
 *
 * Deliberately thin. Size, permissions and timestamps differ so much between a
 * disk, an object store and a remote drive that promising them here would make
 * every future driver a liar.
 */
export interface StorageNode {
  /** Address of the node inside its storage. */
  readonly path: string
  /** Last segment of the path. */
  readonly name: string
  /** Whether it holds bytes or other nodes. */
  readonly kind: NodeKind
  /** Folder containing it. */
  readonly parentPath: string
}

/**
 * Describes a node from its path.
 *
 * @param path - Address of the node.
 * @param kind - Whether it holds bytes or other nodes.
 * @returns The node value object.
 */
export function nodeAt(path: string, kind: NodeKind): StorageNode {
  const normalised = normalisePath(path)
  return {
    path: normalised,
    name: baseName(normalised),
    kind,
    parentPath: parentOf(normalised),
  }
}
