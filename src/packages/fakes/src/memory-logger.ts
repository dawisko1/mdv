import type { LoggerPort } from '@xmled/common'

/**
 * One line recorded by the {@link MemoryLogger}.
 */
export interface LoggedLine {
  /** Importance of the line. */
  readonly level: 'debug' | 'info' | 'error'
  /** Message that was recorded. */
  readonly message: string
  /** Structured payload attached to the message. */
  readonly context?: Readonly<Record<string, unknown>>
}

/**
 * Logger that keeps its lines instead of printing them.
 *
 * A test can assert on what was logged, and a story stays silent.
 */
export class MemoryLogger implements LoggerPort {
  /** Lines recorded so far, in order. */
  public readonly lines: LoggedLine[] = []

  /** {@inheritDoc @xmled/common#LoggerPort.debug} */
  public debug(message: string, context?: Readonly<Record<string, unknown>>): void {
    this.record('debug', message, context)
  }

  /** {@inheritDoc @xmled/common#LoggerPort.info} */
  public info(message: string, context?: Readonly<Record<string, unknown>>): void {
    this.record('info', message, context)
  }

  /** {@inheritDoc @xmled/common#LoggerPort.error} */
  public error(message: string, context?: Readonly<Record<string, unknown>>): void {
    this.record('error', message, context)
  }

  /**
   * Lists the messages recorded at one level.
   *
   * @param level - Level to filter by.
   * @returns The messages recorded at that level.
   */
  public messagesAt(level: LoggedLine['level']): string[] {
    return this.lines.filter((line) => line.level === level).map((line) => line.message)
  }

  /** Appends one line. */
  private record(
    level: LoggedLine['level'],
    message: string,
    context?: Readonly<Record<string, unknown>>,
  ): void {
    this.lines.push(context ? { level, message, context } : { level, message })
  }
}
