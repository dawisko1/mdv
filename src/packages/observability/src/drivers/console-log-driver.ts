import type { LogDriver } from '../contracts'
import type { LogRecord, Severity } from '../model'
import { render } from '../serialization/describe'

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
 * Settings of {@link ConsoleLogDriver}.
 */
export interface ConsoleLogDriverOptions {
  /** Console to write to. */
  readonly output?: ConsoleLike
  /**
   * True to pass the structured payload as a second argument, so browser
   * devtools can expand it.
   *
   * Off by default, because not every console inspects objects: Electron
   * forwards a renderer's console to the terminal by stringifying each
   * argument, where an object arrives as `[object Object]` and the payload —
   * the reason the line was written — is lost.
   */
  readonly inspect?: boolean
}

/**
 * Writes readable records to a console.
 *
 * Everything the record carries ends up in the line itself: a console that
 * cannot expand an object still shows the payload, and a line stays greppable.
 * The record's `code` leads it, because the file and line a console appends
 * point at this driver rather than at whatever wrote the entry.
 */
export class ConsoleLogDriver implements LogDriver {
  /** {@inheritDoc LogDriver.name} */
  public readonly name = 'console'

  private readonly output: ConsoleLike

  /**
   * Creates the driver.
   *
   * @param options - Console to write to, and whether to pass objects through.
   * A console may also be passed directly, which is what most hosts do.
   */
  public constructor(options: ConsoleLogDriverOptions | ConsoleLike = {}) {
    const settings = isConsole(options) ? { output: options } : options
    this.output = settings.output ?? console
    this.inspect = settings.inspect ?? false
  }

  private readonly inspect: boolean

  /** {@inheritDoc LogDriver.write} */
  public write(record: LogRecord): void {
    const duration = record.durationMs === undefined ? '' : ` (${record.durationMs}ms)`
    const details = {
      ...record.context,
      trace: record.trace.traceId,
      ...(record.error ? { error: record.error } : {}),
    }
    const rendered = render(details)
    const headline = `[${record.code ?? record.scope}] ${record.message}${duration}${
      rendered ? ` · ${rendered}` : ''
    }`
    if (this.inspect) {
      this.output[method[record.severity]](headline, details)
      return
    }
    this.output[method[record.severity]](headline)
  }
}

/** Tells a console apart from an options object. */
function isConsole(value: ConsoleLogDriverOptions | ConsoleLike): value is ConsoleLike {
  return typeof (value as ConsoleLike).error === 'function'
}
