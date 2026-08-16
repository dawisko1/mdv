import type { ProfileSink } from '../contracts'
import type { ProfileSpan } from '../model'
import { traceDocument } from './trace-format'

/**
 * The sink used when nothing can be written.
 *
 * A browser has no file to append to and a test does not want one, so spans
 * are kept in memory and can be rendered on demand. It is also the default:
 * turning profiling on must never fail for want of a place to put the result.
 */
export class MemoryProfileSink implements ProfileSink {
  /** {@inheritDoc @xmled/observability#ProfileSink.name} */
  public readonly name = 'memory'

  private readonly spans: ProfileSpan[] = []

  /** {@inheritDoc @xmled/observability#ProfileSink.write} */
  public write(spans: readonly ProfileSpan[]): Promise<void> {
    this.spans.push(...spans)
    return Promise.resolve()
  }

  /** Everything collected so far, in the order it was recorded. */
  public get collected(): readonly ProfileSpan[] {
    return this.spans
  }

  /**
   * Renders what was collected as a Trace Event document.
   *
   * @returns The document a tracing tool can read.
   */
  public document(): string {
    return traceDocument(this.spans)
  }
}
