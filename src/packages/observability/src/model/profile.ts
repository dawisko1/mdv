import type { LogContext } from './log-record'

/**
 * One timed stretch of work, as the profiler records it.
 *
 * A span is what `measure` already knows, kept rather than thrown away: the
 * log line answers "how long did that take" for a person reading a terminal,
 * the span answers "where did the time go" for a tool reading a file.
 */
export interface ProfileSpan {
  /** Name of the work, as given to `measure`. */
  readonly operation: string
  /** Scope of the logger that timed it. */
  readonly scope: string
  /** Wall-clock start, milliseconds since the epoch. */
  readonly startedAt: number
  /** How long it took, milliseconds with fractions. */
  readonly durationMs: number
  /** Whether the work finished or threw. */
  readonly outcome: 'completed' | 'failed'
  /** Trace the work belonged to. */
  readonly traceId: string
  /** Identifier of this span. */
  readonly spanId: string
  /** Structured payload passed to `measure`. */
  readonly context?: LogContext
}

/**
 * Whether profiling is collecting, and where the result goes.
 */
export interface ProfilingSettings {
  /** True to collect spans. Off by default: profiling costs memory. */
  readonly enabled: boolean
  /** Spans buffered before the sink is asked to write. */
  readonly bufferSize?: number
}
