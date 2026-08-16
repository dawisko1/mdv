import type { Severity } from './severity'

/**
 * Structured payload attached to a record.
 *
 * Fields, not a sentence: a formatted string cannot be filtered, grouped or
 * compared, which is the whole difference between an instrument and a print
 * statement.
 */
export type LogContext = Readonly<Record<string, unknown>>

/**
 * Identity that ties records of one operation together.
 */
export interface TraceIdentity {
  /** Identifier shared by everything done for one request or action. */
  readonly traceId: string
  /** Identifier of the current unit of work inside that trace. */
  readonly spanId?: string
  /** Span this one was started from. */
  readonly parentSpanId?: string
}

/**
 * An error, reduced to something a driver can serialise.
 */
export interface RecordedError {
  /** Constructor name of the error. */
  readonly name: string
  /** Message carried by the error. */
  readonly message: string
  /** Stack, when the platform provided one. */
  readonly stack?: string
}

/**
 * One entry handed to a driver.
 */
export interface LogRecord {
  /** Importance of the entry. */
  readonly severity: Severity
  /** Human readable summary, stable enough to group by. */
  readonly message: string
  /** Where it came from: an app, a package, a domain. */
  readonly scope: string
  /**
   * Stable identifier of the component that wrote the entry.
   *
   * A console attributes every line to the file that called it, which for a
   * shared driver is always the driver — a path and a line number that say
   * nothing about the code that actually spoke. The code is the replacement:
   * each scope declares one, so a line is attributable and greppable without
   * a stack trace.
   */
  readonly code?: string
  /** Named unit of work, when the entry belongs to one. */
  readonly operation?: string
  /** Structured payload. */
  readonly context: LogContext
  /** Wall-clock moment, milliseconds since the epoch. */
  readonly timestamp: number
  /** Trace this entry belongs to. */
  readonly trace: TraceIdentity
  /** How long the measured work took, in milliseconds. */
  readonly durationMs?: number
  /** Failure that produced the entry. */
  readonly error?: RecordedError
}

/**
 * Derives a code from a scope.
 *
 * `desktop/storage` becomes `DESKTOP.STORAGE`, which is what a reader greps
 * for. A scope that wants a different identity states one explicitly.
 *
 * @param scope - Scope of the logger.
 * @returns The derived code.
 */
export function codeOfScope(scope: string): string {
  return scope
    .split('/')
    .map((part) => part.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase())
    .filter((part) => part.length > 0)
    .join('.')
}

/**
 * Reduces a thrown value to a recordable error.
 *
 * @param thrown - Value caught in a `catch` clause.
 * @returns The error, described for a driver.
 */
export function recordError(thrown: unknown): RecordedError {
  if (thrown instanceof Error) {
    return {
      name: thrown.name,
      message: thrown.message,
      ...(thrown.stack ? { stack: thrown.stack } : {}),
    }
  }
  return { name: 'UnknownError', message: String(thrown) }
}
