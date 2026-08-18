import { debounce, type Debounced } from '@xmled/common'
import type { ProfileSink } from '../contracts'
import type { ProfileSpan, ProfilingSettings } from '../model'

/** Spans held before the sink is asked to write, when the host names none. */
const DEFAULT_BUFFER = 256

/**
 * How long the profiler waits, after the last span, before writing anyway.
 *
 * Without it a run that produces fewer spans than the buffer writes nothing at
 * all — which is every short run, and is what made an enabled profiler look
 * like a broken one.
 */
const SETTLE_MS = 1000

/**
 * Collects what `measure` timed.
 *
 * Profiling is off unless a deployment turns it on, and when it is off this
 * costs one boolean per measured call — which is why `measure` can hand every
 * span here unconditionally instead of every caller asking first.
 */
export class Profiler {
  private buffer: ProfileSpan[] = []

  private readonly settle: Debounced<[]>

  /**
   * Creates the profiler.
   *
   * @param sink - Where collected spans go.
   * @param settings - Whether to collect, and how much to hold.
   */
  public constructor(
    private readonly sink: ProfileSink,
    private readonly settings: ProfilingSettings,
  ) {
    this.settle = debounce(() => {
      void this.flush()
    }, SETTLE_MS)
  }

  /** True when spans are being collected. */
  public get enabled(): boolean {
    return this.settings.enabled
  }

  /**
   * Records one timed stretch of work.
   *
   * @param span - Span produced by `measure`.
   */
  public record(span: ProfileSpan): void {
    if (!this.settings.enabled) {
      return
    }
    this.buffer.push(span)
    if (this.buffer.length >= (this.settings.bufferSize ?? DEFAULT_BUFFER)) {
      void this.flush()
      return
    }
    // A full buffer is not the only reason to write. A run that never fills one
    // used to end with everything it measured still in memory, so an enabled
    // profiler produced no file and looked broken.
    this.settle()
  }

  /**
   * Hands everything collected so far to the sink.
   *
   * The buffer is cleared before the write is awaited, so spans produced while
   * a flush is in flight are kept for the next one rather than written twice.
   *
   * @returns A promise resolved once the sink has taken the spans.
   */
  public async flush(): Promise<void> {
    if (this.buffer.length === 0) {
      return
    }
    const pending = this.buffer
    this.buffer = []
    await this.sink.write(pending)
  }
}
