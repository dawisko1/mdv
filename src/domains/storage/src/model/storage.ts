import type { StorageNode } from './node'

/**
 * A folder the user has opened, and the entry point of everything below it.
 *
 * Phase 1 opens folders on the local disk. A connected storage — a drive, a
 * bucket, a server — is the same value with a different driver behind it,
 * which is why nothing here names a file system.
 */
export interface StorageRoot {
  /** Stable identifier of the root within the session. */
  readonly id: string
  /** Name shown to the user. */
  readonly label: string
  /** Address the root sits at inside its storage. */
  readonly path: string
  /** Driver serving it. */
  readonly driver: string
}

/**
 * What the system behind a driver can actually do.
 *
 * A read-only storage is a legitimate storage: the workbench asks before it
 * offers a rename, rather than offering it and failing.
 */
export interface StorageCapabilities {
  /** True when contents can be written. */
  readonly write: boolean
  /** True when nodes can be created. */
  readonly create: boolean
  /** True when nodes can be removed. */
  readonly remove: boolean
  /** True when nodes can be renamed or moved. */
  readonly move: boolean
  /** True when the driver can ask the user to choose a folder. */
  readonly browse: boolean
  /**
   * True when part of a file can be read and written without the whole.
   *
   * What separates a storage that can open a document larger than memory from
   * one that cannot. A driver without it is not deficient — an API that serves
   * whole documents genuinely has no ranges — so the editor asks before
   * choosing how to open anything (ADR 034).
   */
  readonly ranges: boolean
}

/** Everything permitted, the shape a read-write disk reports. */
export const fullCapabilities: StorageCapabilities = {
  write: true,
  create: true,
  remove: true,
  move: true,
  browse: true,
  ranges: true,
}

/**
 * What happened to a storage, announced after the fact.
 *
 * Views subscribe to this instead of re-listing folders on a timer, and the
 * workspace uses it to follow a document whose file has just been renamed.
 */
export type StorageChange =
  | { readonly kind: 'created'; readonly node: StorageNode }
  | { readonly kind: 'renamed'; readonly node: StorageNode; readonly previousPath: string }
  | { readonly kind: 'moved'; readonly node: StorageNode; readonly previousPath: string }
  | { readonly kind: 'removed'; readonly path: string }
  | { readonly kind: 'root-opened'; readonly root: StorageRoot }
  | { readonly kind: 'root-closed'; readonly rootId: string }
