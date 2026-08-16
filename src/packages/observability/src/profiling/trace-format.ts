import type { ProfileSpan } from '../model'

/** Microseconds in a millisecond. */
const MICROSECONDS = 1000

/**
 * One entry of the Trace Event Format.
 *
 * The shape is not ours: it is what `chrome://tracing` and Perfetto read. See
 * the Trace Event Format specification for the meaning of the short names.
 */
export interface TraceEvent {
  /** Name shown on the timeline. */
  readonly name: string
  /** Comma-separated categories, used for filtering. */
  readonly cat: string
  /** Phase. `X` is a complete event: one entry carrying its own duration. */
  readonly ph: 'X'
  /** Start, in microseconds. */
  readonly ts: number
  /** Duration, in microseconds. */
  readonly dur: number
  /** Process identifier; the scope, so each component gets its own track. */
  readonly pid: string
  /** Thread identifier; the trace, so one request reads as one lane. */
  readonly tid: string
  /** Everything else, shown when an event is selected. */
  readonly args: Readonly<Record<string, unknown>>
}

/**
 * Converts a span into a trace event.
 *
 * @param span - Span to convert.
 * @returns The event a tracing tool can read.
 */
export function toTraceEvent(span: ProfileSpan): TraceEvent {
  return {
    name: span.operation,
    cat: span.scope,
    ph: 'X',
    ts: Math.round(span.startedAt * MICROSECONDS),
    dur: Math.round(span.durationMs * MICROSECONDS),
    pid: span.scope,
    tid: span.traceId,
    args: { outcome: span.outcome, spanId: span.spanId, ...span.context },
  }
}

/**
 * Renders spans as a Trace Event document.
 *
 * The file is a JSON array, which is the format's streaming form: a reader
 * tolerates a missing closing bracket, so a profile is still usable after a
 * crash — which is when it is most wanted.
 *
 * @param spans - Spans to render.
 * @returns The document text.
 */
export function traceDocument(spans: readonly ProfileSpan[]): string {
  return `[\n${spans.map((span) => JSON.stringify(toTraceEvent(span))).join(',\n')}\n]\n`
}

/**
 * Renders spans as lines to append to an open Trace Event document.
 *
 * @param spans - Spans to render.
 * @param first - True when these are the first lines of the file.
 * @returns The text to append.
 */
export function traceLines(spans: readonly ProfileSpan[], first: boolean): string {
  const rendered = spans.map((span) => JSON.stringify(toTraceEvent(span))).join(',\n')
  if (spans.length === 0) {
    return ''
  }
  return first ? `[\n${rendered}` : `,\n${rendered}`
}
