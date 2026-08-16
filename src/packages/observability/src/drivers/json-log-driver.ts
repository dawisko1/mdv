import type { LogDriver } from '../contracts'
import type { LogRecord } from '../model'
import { describe } from '../serialization/describe'

/**
 * Receives one serialised record per call.
 */
export type LineSink = (line: string) => void

/**
 * Writes one JSON object per line.
 *
 * The format every log collector understands, and the reason records are
 * structured in the first place: a query can filter on severity, scope or
 * trace without parsing prose.
 */
export class JsonLogDriver implements LogDriver {
  /** {@inheritDoc LogDriver.name} */
  public readonly name = 'json'

  /**
   * Creates the driver.
   *
   * @param write - Sink each line is handed to.
   */
  public constructor(private readonly write_: LineSink) {}

  /** {@inheritDoc LogDriver.write} */
  public write(record: LogRecord): void {
    this.write_(
      `${JSON.stringify({
        // Context is spread first so the envelope always wins. A caller who
        // happens to name a field `severity` or `scope` would otherwise
        // overwrite the very fields a query filters on, and the corruption
        // would be invisible in the output.
        //
        // Described again rather than trusted: this driver is public, and a
        // caller building a record by hand can still hand it a value that
        // `JSON.stringify` would throw on.
        ...(describe(record.context) as Record<string, unknown>),
        time: new Date(record.timestamp).toISOString(),
        severity: record.severity,
        scope: record.scope,
        ...(record.code ? { code: record.code } : {}),
        message: record.message,
        traceId: record.trace.traceId,
        ...(record.trace.spanId ? { spanId: record.trace.spanId } : {}),
        ...(record.operation ? { operation: record.operation } : {}),
        ...(record.durationMs === undefined ? {} : { durationMs: record.durationMs }),
        ...(record.error ? { error: record.error } : {}),
      })}\n`,
    )
  }
}
