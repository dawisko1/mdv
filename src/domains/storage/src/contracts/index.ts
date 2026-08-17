import type { NodeKind, StorageCapabilities, StorageNode } from '../model'

/**
 * A system that can hold nodes, expressed as the operations the domain needs.
 *
 * This is the whole platform boundary of the domain. A driver translates an
 * intent into whatever its system actually supports — `node:fs` on the
 * desktop, IPC in a renderer, HTTP in a browser, a map in a test — and the
 * domain never learns which of those it is talking to.
 *
 * Paths are opaque to the domain except for their separator: it composes and
 * compares them, and the driver resolves them.
 */
export interface StorageDriver {
  /** Diagnostic name, recorded on every operation. */
  readonly name: string

  /** What the system behind this driver can do. */
  readonly capabilities: StorageCapabilities

  /**
   * Lists the direct children of a folder.
   *
   * @param path - Folder to read.
   * @returns The children, in whatever order the system gives them.
   */
  list(path: string): Promise<readonly StorageNode[]>

  /**
   * Reads a file as UTF-8 text.
   *
   * @param path - File to read.
   * @returns The contents.
   */
  read(path: string): Promise<string>

  /**
   * Writes UTF-8 text, creating the file when it is missing.
   *
   * @param path - File to write.
   * @param contents - Text to store.
   */
  write(path: string, contents: string): Promise<void>

  /**
   * Creates a folder, including any missing parent.
   *
   * @param path - Folder to create.
   */
  createFolder(path: string): Promise<void>

  /**
   * Removes a node.
   *
   * @param path - Node to remove.
   * @param kind - Whether it holds bytes or other nodes.
   * @param recursive - True to remove a folder's contents with it.
   */
  remove(path: string, kind: NodeKind, recursive: boolean): Promise<void>

  /**
   * Moves a node, which is also how it is renamed.
   *
   * @param from - Where it is now.
   * @param to - Where it should be.
   */
  move(from: string, to: string): Promise<void>

  /**
   * Tests whether a path exists.
   *
   * @param path - Path to test.
   * @returns True when something is there.
   */
  exists(path: string): Promise<boolean>

  /**
   * Measures a file without reading it.
   *
   * Present only when {@link StorageCapabilities.ranges} is true. This is the
   * question that decides how a document is opened at all, so it has to be
   * answerable on a file far too large to read (ADR 034).
   *
   * @param path - File to measure.
   * @returns Its length in bytes.
   */
  measure?(path: string): Promise<number>

  /**
   * Reads part of a file.
   *
   * Present only when {@link StorageCapabilities.ranges} is true.
   *
   * @param path - File to read.
   * @param start - Offset to read from, in bytes.
   * @param end - Offset to read to, exclusive.
   * @returns The text of that range.
   */
  readRange?(path: string, start: number, end: number): Promise<string>

  /**
   * Replaces part of a file, leaving the rest untouched.
   *
   * Present only when {@link StorageCapabilities.ranges} is true. Saving a
   * document by rewriting it whole costs its whole size on every keystroke's
   * worth of work; replacing a range costs the edit.
   *
   * @param path - File to change.
   * @param start - Offset to replace from, in bytes.
   * @param end - Offset to replace to, exclusive.
   * @param text - Text to put in its place.
   */
  replaceRange?(path: string, start: number, end: number, text: string): Promise<void>

  /**
   * Asks the user to choose a folder.
   *
   * Present only when {@link StorageCapabilities.browse} is true — a browser
   * tab and a test have no dialog to show.
   *
   * @returns The chosen folder, or `null` when the user cancelled.
   */
  browse?(): Promise<string | null>
}

/**
 * Remembers which folders the user has opened.
 *
 * Implemented by the host so a workspace reopens where it was left, in the
 * same place the return point and the preferences live.
 */
export interface StorageRootRepository {
  /**
   * Reads the roots opened in the previous session.
   *
   * @returns The stored root paths, most recent first.
   */
  load(): Promise<readonly string[]>

  /**
   * Stores the roots currently open.
   *
   * @param paths - Root paths to remember.
   */
  save(paths: readonly string[]): Promise<void>
}
