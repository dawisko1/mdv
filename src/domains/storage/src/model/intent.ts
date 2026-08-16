import type { NodeKind } from './node'

/**
 * A request to bring a node into existence.
 *
 * Intents are the vocabulary the domain publishes, for the same reason the
 * workspace publishes a `Placement` rather than a drag event (ADR 016): what
 * the user meant outlives however they expressed it, and a driver can satisfy
 * "create this folder" on a disk, over HTTP, or in memory.
 */
export interface CreateNodeIntent {
  /** Folder the node is created in. */
  readonly parentPath: string
  /** Name it should be given. */
  readonly name: string
  /** Whether it holds bytes or other nodes. */
  readonly kind: NodeKind
  /** Initial contents of a file; ignored for a folder. */
  readonly contents?: string
}

/**
 * A request to give a node another name, in the folder it already sits in.
 */
export interface RenameNodeIntent {
  /** Node being renamed. */
  readonly path: string
  /** Name it should be given. */
  readonly name: string
}

/**
 * A request to put a node in a different folder, under the same name.
 */
export interface MoveNodeIntent {
  /** Node being moved. */
  readonly path: string
  /** Folder it should end up in. */
  readonly destination: string
}

/**
 * A request to remove a node.
 */
export interface DeleteNodeIntent {
  /** Node being removed. */
  readonly path: string
  /** True to remove a folder together with everything below it. */
  readonly recursive?: boolean
}

/**
 * A request to make a folder available to the user.
 */
export interface OpenFolderIntent {
  /**
   * Folder to open. When absent the driver is asked to obtain one from the
   * user — a native dialog on the desktop — which is the only part of "open a
   * folder" that is platform-specific.
   */
  readonly path?: string
  /** Name shown for the folder, its base name by default. */
  readonly label?: string
}
