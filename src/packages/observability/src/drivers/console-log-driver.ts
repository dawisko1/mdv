import type { LogDriver } from '../contracts'
import type { LogRecord, Severity } from '../model'

/**
 * The console methods this driver uses.
 *
 * Injected so the driver can be tested, and so a host with an unusual console
 * can supply its own.
 */
export interface ConsoleLike {
  error(...args: unknown[]): void
  warn(...args: unknown[]): void
  info(...args: unknown[]): void
  debug(...args: unknown[]): void
}

const method: Readonly<Record<Severity, keyof ConsoleLike>> = {
  error: 'error',
  warning: 'warn',
  info: 'info',
  debug: 'debug',
}

/**
 * Writes readable records to a console.
 *
 * Meant for a developer watching a terminal or the browser devtools: the
 * message stays scannable and the structure is passed as an object, so it can
 * still be expanded and inspected rather than being flattened into a string.
 */
export class ConsoleLogDriver implements LogDriver {
  /** {@inheritDoc LogDriver.name} */
  public readonly name = 'console'

  /**
   * Creates the driver.
   *
   * @param output - Console to write to.
   */
  public constructor(private readonly output: ConsoleLike = console) {}

  /** {@inheritDoc LogDriver.write} */
  public write(record: LogRecord): void {
    const duration = record.durationMs === undefined ? '' : ` (${record.durationMs}ms)`
    const headline = `[${record.scope}] ${record.message}${duration}`
    const details = {
      ...record.context,
      trace: record.trace.traceId,
      ...(record.error ? { error: record.error } : {}),
    }
    this.output[method[record.severity]](headline, details)
  }
}
