import type { LogDriver, LoggingSettings, TimeSource, TraceFactory } from '../contracts'
import {
  codeOfScope,
  passes,
  recordError,
  type LogContext,
  type LogRecord,
  type Severity,
  type TraceIdentity,
} from '../model'
import { describeContext } from '../serialization/describe'
import type { Profiler } from '../profiling/profiler'

/**
 * How a failure inside {@link Logger.unsafe} should be handled.
 *
 * @typeParam T - Value the guarded work produces.
 */
export interface UnsafeOptions<T> {
  /**
   * Value returned when the work throws, or a function producing it from the
   * error. This is the failure boundary: with it the caller continues, without
   * it the caller receives `undefined`.
   */
  readonly fallback?: T | ((error: Error) => T)
  /** Severity of the record written on failure, `error` by default. */
  readonly severity?: Severity
  /** Fields added to the record. */
  readonly context?: LogContext
  /** True to log the failure and then rethrow it. */
  readonly rethrow?: boolean
  /** Always runs afterwards, whether the work succeeded or failed. */
  readonly onFinally?: () => void
}

/**
 * The observability instrument.
 *
 * Three capabilities, because three is what the rest of the system keeps
 * reinventing badly: writing a structured record, running something that may
 * throw without scattering `try`/`catch`, and timing work with the best clock
 * the platform has.
 *
 * Every record carries a scope and a trace, so a line can be traced back to
 * the component that wrote it and forward to everything else done for the same
 * request.
 */
export class Logger {
  /**
   * Creates a logger.
   *
   * @param driver - Where records go.
   * @param time - Clocks used for timestamps and durations.
   * @param traces - Produces trace and span identifiers.
   * @param settings - Threshold, scope and base context.
   * @param trace - Trace this logger writes under.
   * @param profiler - Collector every measured span is offered to. Absent
   * means nothing is collected, which is what a host that never turned
   * profiling on gets.
   */
  public constructor(
    private readonly driver: LogDriver,
    private readonly time: TimeSource,
    private readonly traces: TraceFactory,
    private readonly settings: LoggingSettings,
    private readonly trace: TraceIdentity = { traceId: 'root' },
    private readonly profiler?: Profiler,
  ) {}

  /** Scope every record of this logger carries. */
  public get scope(): string {
    return this.settings.scope
  }

  /** Trace every record of this logger belongs to. */
  public get traceIdentity(): TraceIdentity {
    return this.trace
  }

  /**
   * Derives a logger for a narrower scope.
   *
   * The edge names the scope — which app, package or domain is speaking — so a
   * record is attributable without a stack trace.
   *
   * @param scope - Name of the narrower scope.
   * @param context - Fields added to every record of the child.
   * @param code - Identity of the component, derived from the scope when
   * absent. Declaring one is how a module gives its records a stable name to
   * be grepped by, instead of the driver's own file and line.
   * @returns The derived logger.
   */
  public child(scope: string, context: LogContext = {}, code?: string): Logger {
    const nested = `${this.settings.scope}/${scope}`
    return new Logger(
      this.driver,
      this.time,
      this.traces,
      {
        ...this.settings,
        scope: nested,
        code: code ?? codeOfScope(nested),
        context: { ...this.settings.context, ...context },
      },
      this.trace,
      this.profiler,
    )
  }

  /**
   * Derives a logger that writes under a new trace.
   *
   * @param traceId - Identifier shared by everything in the operation, created
   * when absent.
   * @param context - Fields added to every record of the derived logger.
   * @returns The derived logger.
   */
  public withTrace(traceId: string = this.traces.create(), context: LogContext = {}): Logger {
    return new Logger(
      this.driver,
      this.time,
      this.traces,
      { ...this.settings, context: { ...this.settings.context, ...context } },
      { traceId },
      this.profiler,
    )
  }

  /**
   * Writes a record.
   *
   * @param severity - Importance of the entry.
   * @param message - Human readable summary.
   * @param context - Structured payload.
   */
  public log(severity: Severity, message: string, context: LogContext = {}): void {
    this.write({ severity, message, context })
  }

  /**
   * Records a failure.
   *
   * @param message - Human readable summary.
   * @param context - Structured payload.
   */
  public error(message: string, context: LogContext = {}): void {
    this.log('error', message, context)
  }

  /**
   * Records something suspicious that did not stop the work.
   *
   * @param message - Human readable summary.
   * @param context - Structured payload.
   */
  public warn(message: string, context: LogContext = {}): void {
    this.log('warning', message, context)
  }

  /**
   * Records a notable step.
   *
   * @param message - Human readable summary.
   * @param context - Structured payload.
   */
  public info(message: string, context: LogContext = {}): void {
    this.log('info', message, context)
  }

  /**
   * Records detail useful only when diagnosing.
   *
   * @param message - Human readable summary.
   * @param context - Structured payload.
   */
  public debug(message: string, context: LogContext = {}): void {
    this.log('debug', message, context)
  }

  /**
   * Runs work that may throw, inside one failure boundary.
   *
   * @param operation - Name of the work, used to group records.
   * @param run - The unsafe call.
   * @param options - Failure boundary and extra context.
   * @returns What the work produced, or the fallback when it threw.
   */
  public unsafe<T>(
    operation: string,
    run: () => T,
    options: UnsafeOptions<T> & { readonly fallback: T | ((error: Error) => T) },
  ): T
  public unsafe<T>(operation: string, run: () => T, options?: UnsafeOptions<T>): T | undefined
  public unsafe<T>(operation: string, run: () => T, options: UnsafeOptions<T> = {}): T | undefined {
    try {
      return run()
    } catch (thrown) {
      return this.handleFailure(operation, thrown, options)
    } finally {
      options.onFinally?.()
    }
  }

  /**
   * Runs asynchronous work that may throw, inside one failure boundary.
   *
   * @param operation - Name of the work, used to group records.
   * @param run - The unsafe call.
   * @param options - Failure boundary and extra context.
   * @returns What the work produced, or the fallback when it threw.
   */
  public async unsafeAsync<T>(
    operation: string,
    run: () => Promise<T>,
    options: UnsafeOptions<T> & { readonly fallback: T | ((error: Error) => T) },
  ): Promise<T>
  public async unsafeAsync<T>(
    operation: string,
    run: () => Promise<T>,
    options?: UnsafeOptions<T>,
  ): Promise<T | undefined>
  public async unsafeAsync<T>(
    operation: string,
    run: () => Promise<T>,
    options: UnsafeOptions<T> = {},
  ): Promise<T | undefined> {
    try {
      return await run()
    } catch (thrown) {
      return this.handleFailure(operation, thrown, options)
    } finally {
      options.onFinally?.()
    }
  }

  /**
   * Times work and records how long it took.
   *
   * @param operation - Name of the work.
   * @param run - Work to time.
   * @param context - Structured payload added to the record.
   * @returns What the work produced.
   */
  public measure<T>(operation: string, run: () => T, context: LogContext = {}): T {
    const started = this.time.monotonic()
    const span = this.startSpan(operation)
    try {
      const result = run()
      span.finish({ severity: 'debug', started, context, outcome: 'completed' })
      return result
    } catch (thrown) {
      span.finish({ severity: 'error', started, context, outcome: 'failed', thrown })
      throw thrown
    }
  }

  /**
   * Times asynchronous work and records how long it took.
   *
   * @param operation - Name of the work.
   * @param run - Work to time.
   * @param context - Structured payload added to the record.
   * @returns What the work produced.
   */
  public async measureAsync<T>(
    operation: string,
    run: () => Promise<T>,
    context: LogContext = {},
  ): Promise<T> {
    const started = this.time.monotonic()
    const span = this.startSpan(operation)
    try {
      const result = await run()
      span.finish({ severity: 'debug', started, context, outcome: 'completed' })
      return result
    } catch (thrown) {
      span.finish({ severity: 'error', started, context, outcome: 'failed', thrown })
      throw thrown
    }
  }

  /**
   * Flushes whatever the profiler has collected.
   *
   * A host calls this before it exits: a profile still sitting in a buffer is
   * a profile nobody gets to read.
   *
   * @returns A promise resolved once the spans have been written.
   */
  public flushProfile(): Promise<void> {
    return this.profiler?.flush() ?? Promise.resolve()
  }

  /** Opens a span and returns how to close it. */
  private startSpan(operation: string): {
    finish: (input: {
      severity: Severity
      started: number
      context: LogContext
      outcome: 'completed' | 'failed'
      thrown?: unknown
    }) => void
  } {
    const spanId = this.traces.create()
    const startedAt = this.time.now()
    return {
      finish: (input) => {
        const durationMs = round(this.time.monotonic() - input.started)
        this.write({
          severity: input.severity,
          message: `${operation} ${input.outcome}`,
          context: { ...input.context, outcome: input.outcome },
          operation,
          durationMs,
          spanId,
          ...(input.thrown === undefined ? {} : { thrown: input.thrown }),
        })
        // Offered unconditionally: a disabled profiler discards it for the
        // cost of reading one boolean, and `measure` stays free of a flag.
        this.profiler?.record({
          operation,
          scope: this.settings.scope,
          startedAt,
          durationMs,
          outcome: input.outcome,
          traceId: this.trace.traceId,
          spanId,
          context: { ...this.settings.context, ...input.context },
        })
      },
    }
  }

  /** Logs a failure and resolves the boundary the caller asked for. */
  private handleFailure<T>(
    operation: string,
    thrown: unknown,
    options: UnsafeOptions<T>,
  ): T | undefined {
    const error = thrown instanceof Error ? thrown : new Error(String(thrown))
    this.write({
      severity: options.severity ?? 'error',
      message: `${operation} failed`,
      context: { ...options.context, operation },
      operation,
      thrown,
    })
    if (options.rethrow) {
      throw error
    }
    return typeof options.fallback === 'function'
      ? (options.fallback as (failure: Error) => T)(error)
      : options.fallback
  }

  /** Builds a record and hands it to the driver when it passes the threshold. */
  private write(input: {
    severity: Severity
    message: string
    context: LogContext
    operation?: string
    durationMs?: number
    spanId?: string
    thrown?: unknown
  }): void {
    if (!passes(this.settings.severity, input.severity)) {
      return
    }
    const record: LogRecord = {
      severity: input.severity,
      message: input.message,
      scope: this.settings.scope,
      code: this.settings.code ?? codeOfScope(this.settings.scope),
      // Described once, here, so no driver has to decide what to do with a
      // class instance, a cyclic object, or a `BigInt`.
      context: describeContext({ ...this.settings.context, ...input.context }),
      timestamp: this.time.now(),
      trace: input.spanId ? { ...this.trace, spanId: input.spanId } : this.trace,
      ...(input.operation ? { operation: input.operation } : {}),
      ...(input.durationMs === undefined ? {} : { durationMs: input.durationMs }),
      ...(input.thrown === undefined ? {} : { error: recordError(input.thrown) }),
    }
    this.driver.write(record)
  }
}

/** Keeps a duration readable without losing sub-millisecond detail. */
function round(value: number): number {
  return Math.round(value * 1000) / 1000
}
