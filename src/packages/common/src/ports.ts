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
