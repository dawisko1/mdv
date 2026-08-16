import type { LogRecord, ProfileSpan, Severity } from '../model'

/**
 * Where records go.
 *
 * The logging package has no opinion on the mechanism — a console, a file, a
 * collector, a window — so every platform difference lives behind this one
 * method. A host binds the driver it can support at boot.
 */
export interface LogDriver {
  /** Diagnostic name of the driver. */
  readonly name: string

  /**
   * Writes one record.
   *
   * @param record - Entry to write.
   */
  write(record: LogRecord): void
}

/**
 * Where collected profile spans go.
 *
 * Separate from {@link LogDriver} because the destinations differ in kind: a
 * log line is written one at a time to something line-oriented, a profile is
 * written in batches to something a tool will open later. A host that can
 * write files binds a file sink; one that cannot keeps spans in memory.
 */
export interface ProfileSink {
  /** Diagnostic name of the sink. */
  readonly name: string

  /**
   * Takes a batch of spans.
   *
   * @param spans - Spans collected since the last write.
   * @returns A promise resolved once the batch has been taken.
   */
  write(spans: readonly ProfileSpan[]): Promise<void>
}

/**
 * Time, at the two resolutions observability needs.
 *
 * Wall-clock time says *when*; the monotonic reading says *how long*, and must
 * not move when the system clock is adjusted. Both are supplied by the edge,
 * because the best available source differs between a browser, Node and a
 * mobile runtime.
 */
export interface TimeSource {
  /**
   * Reads wall-clock time.
   *
   * @returns Milliseconds since the Unix epoch.
   */
  now(): number

  /**
   * Reads the high resolution counter.
   *
   * @returns Milliseconds since an arbitrary origin, fractions included.
   */
  monotonic(): number
}

/**
 * Produces trace and span identifiers.
 */
export interface TraceFactory {
  /**
   * Creates an identifier.
   *
   * @returns An identifier unique enough to correlate records.
   */
  create(): string
}

/**
 * Settings of the logging facade.
 */
export interface LoggingSettings {
  /** Least important severity that is written. */
  readonly severity: Severity
  /** Scope given to the root logger. */
  readonly scope: string
  /**
   * Stable identifier of the component, derived from the scope when absent.
   * This is what replaces the file and line a console would otherwise attach.
   */
  readonly code?: string
  /** Context added to every record. */
  readonly context?: Readonly<Record<string, unknown>>
}
