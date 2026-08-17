/**
 * Metadata describing one entry of a directory listing.
 */
export interface FileEntry {
  /** Absolute path of the entry. */
  readonly path: string
  /** Base name of the entry. */
  readonly name: string
  /** True when the entry can contain other entries. */
  readonly directory: boolean
}

/**
 * Storage boundary of the application.
 *
 * Domains depend on this abstraction only; Electron, the browser, and the test
 * suite each bind their own implementation in the container.
 */
export interface FileSystemPort {
  /**
   * Reads a file as UTF-8 text.
   *
   * @param path - Absolute path of the file.
   * @returns The file contents.
   */
  read(path: string): Promise<string>

  /**
   * Writes UTF-8 text, creating the file when missing.
   *
   * @param path - Absolute path of the file.
   * @param contents - Text to store.
   */
  write(path: string, contents: string): Promise<void>

  /**
   * Lists the direct children of a directory.
   *
   * @param path - Absolute path of the directory.
   * @returns The entries, unsorted.
   */
  list(path: string): Promise<readonly FileEntry[]>

  /**
   * Measures a file without reading it.
   *
   * Optional: a storage serving whole documents has nothing to measure part of.
   * A reader that cannot bound its read has to take the whole file, which for a
   * very large one is the thing to avoid (ADR 034).
   *
   * @param path - Absolute path of the file.
   * @returns Its length in bytes.
   */
  measure?(path: string): Promise<number>

  /**
   * Reads part of a file.
   *
   * Optional, for the same reason as {@link FileSystemPort.measure}.
   *
   * @param path - Absolute path of the file.
   * @param start - Offset to read from, in bytes.
   * @param end - Offset to read to, exclusive.
   * @returns The text of that range.
   */
  readRange?(path: string, start: number, end: number): Promise<string>

  /**
   * Tests whether a path exists.
   *
   * @param path - Absolute path to test.
   * @returns True when the path exists.
   */
  exists(path: string): Promise<boolean>
}

/**
 * Wall-clock boundary, injected so that time-dependent logic stays testable.
 */
export interface ClockPort {
  /**
   * Reads the current time.
   *
   * @returns Milliseconds since the Unix epoch.
   */
  now(): number
}

/**
 * Structured logging boundary.
 */
export interface LoggerPort {
  /**
   * Records a diagnostic message.
   *
   * @param message - Message to record.
   * @param context - Structured payload attached to the message.
   */
  debug(message: string, context?: Readonly<Record<string, unknown>>): void

  /**
   * Records an operational message.
   *
   * @param message - Message to record.
   * @param context - Structured payload attached to the message.
   */
  info(message: string, context?: Readonly<Record<string, unknown>>): void

  /**
   * Records a failure.
   *
   * @param message - Message to record.
   * @param context - Structured payload attached to the message.
   */
  error(message: string, context?: Readonly<Record<string, unknown>>): void
}

/**
 * Where the open workspace lives.
 *
 * A root used to be captured once, at container construction, by everything
 * that needed one. Opening a second folder then left every index reading the
 * first — two workspaces mixed into one picture, with no way back. Asking for
 * the root instead of holding it is what lets it change during a session.
 */
export interface WorkspaceRootPort {
  /**
   * Reads the root of the workspace currently open.
   *
   * @returns The absolute path of the open workspace.
   */
  current(): string
}

/**
 * Wraps a root that will never change.
 *
 * For a host or a test that opens exactly one workspace and is done.
 *
 * @param path - Absolute path of the workspace.
 * @returns A port answering with that path forever.
 */
export function fixedRoot(path: string): WorkspaceRootPort {
  return { current: () => path }
}

/**
 * Reads a root supplied as either a path or a port.
 *
 * Lets a caller that has only a string keep passing one while the product
 * moves to the port.
 *
 * @param root - Path of the workspace, or a port answering with it.
 * @returns A port answering with the root.
 */
export function asRootPort(root: string | WorkspaceRootPort): WorkspaceRootPort {
  return typeof root === 'string' ? fixedRoot(root) : root
}
