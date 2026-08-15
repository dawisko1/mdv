import type { LogDriver } from '../contracts'
import type { LogRecord, Severity } from '../model'

/**
 * Keeps records instead of writing them.
 *
 * Used by tests, by Storybook and by any host that wants observability without
 * output — and it is what makes assertions about *what the system reported*
 * possible at all.
 */
export class MemoryLogDriver implements LogDriver {
  /** {@inheritDoc LogDriver.name} */
  public readonly name = 'memory'

  /** Records written so far, in order. */
  public readonly records: LogRecord[] = []

  /** {@inheritDoc LogDriver.write} */
  public write(record: LogRecord): void {
    this.records.push(record)
  }

  /**
   * Lists the messages written at one severity.
   *
   * @param severity - Severity to filter by.
   * @returns The messages, in order.
   */
  public messagesAt(severity: Severity): string[] {
    return this.records.filter((record) => record.severity === severity).map((r) => r.message)
  }

  /**
   * Finds the records belonging to one trace.
   *
   * @param traceId - Trace to filter by.
   * @returns The records of that trace, in order.
   */
  public trace(traceId: string): LogRecord[] {
    return this.records.filter((record) => record.trace.traceId === traceId)
  }

  /**
   * Forgets everything written so far.
   */
  public clear(): void {
    this.records.length = 0
  }
}
